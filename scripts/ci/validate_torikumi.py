"""Validate the public torikumi JSON payload produced by `update_sumo_data.py`.

Mirrors the inline validation previously duplicated across multiple GitHub
Actions workflows. Returns exit code 0 on success, 1 on validation failure.

Usage:
    python scripts/ci/validate_torikumi.py [path/to/torikumi.json]
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import json
import os
import re
import sys
from pathlib import Path

REQUIRED_KEYS = (
    "bashoId",
    "updatedAt",
    "resultUpdatedAt",
    "scheduleUpdatedAt",
    "resultDays",
    "scheduleDays",
)
EXPECTED_DAY_COUNT = 15
DEFAULT_PATH = "public/api/v1/torikumi.json"
PROFILE_ID_RE = re.compile(r"/profile/(\d+)/")
DEFAULT_MAX_AGE_DAYS = 60
DEFAULT_WARN_AGE_DAYS = 14


def profile_id(match: dict, side: str) -> int:
    value = match.get(f"{side}Id")
    if value is None:
        found = PROFILE_ID_RE.search(str(match.get(f"{side}ProfileUrl", "")))
        value = int(found.group(1)) if found else 0
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        raise ValueError(f"{side} participant id must be a positive integer")
    return value


def validate_published_schedules(data: dict) -> None:
    schedule_days = data["scheduleDays"]
    if not isinstance(schedule_days, list):
        raise ValueError("scheduleDays must be an array")
    for archive_day in schedule_days:
        if not isinstance(archive_day, dict):
            raise ValueError("schedule day must be an object")
        if archive_day.get("status") != "published":
            continue
        day = archive_day.get("day", "unknown")
        day_data = archive_day.get("data")
        if not isinstance(day_data, dict):
            raise ValueError(f"published schedule day={day} data must be an object")
        participants: set[int] = set()
        participant_divisions: dict[int, str] = {}
        appearances: Counter[int] = Counter()
        ordinary_bouts: set[tuple[int, int]] = set()
        permitted_absentee_overlap: set[int] = set()
        absentee_ids: set[int] = set()
        unpublished_divisions: list[str] = []
        for division in ("makuuchi", "juryo"):
            division_data = day_data.get(division)
            if not isinstance(division_data, dict):
                raise ValueError(f"day={day} division={division} must be an object")
            matches = division_data.get("matches")
            if not isinstance(matches, list):
                raise ValueError(f"day={day} division={division} matches must be an array")
            if not matches:
                unpublished_divisions.append(division)
            absentees = division_data.get("absentees", [])
            if not isinstance(absentees, list):
                raise ValueError(f"day={day} division={division} absentees must be an array")
            bout_numbers: set[int] = set()
            for bout in matches:
                if not isinstance(bout, dict):
                    raise ValueError(f"day={day} division={division} match must be an object")
                east, west = profile_id(bout, "east"), profile_id(bout, "west")
                if east == west:
                    raise ValueError(f"day={day} bout has identical participants")
                pair = tuple(sorted((east, west)))
                is_playoff = bout.get("isPlayoff") is True
                if bout.get("isPlayoff") not in (None, True):
                    raise ValueError(f"day={day} isPlayoff must be true when present")
                if is_playoff and day != 15:
                    raise ValueError(f"day={day} playoff marker is only valid on day 15")
                bout_no = bout.get("boutNo")
                if isinstance(bout_no, bool) or not isinstance(bout_no, int) or bout_no <= 0:
                    raise ValueError(f"day={day} boutNo must be a positive integer")
                if bout_no in bout_numbers:
                    raise ValueError(f"day={day} division={division} duplicate boutNo {bout_no}")
                bout_numbers.add(bout_no)
                if not is_playoff and pair in ordinary_bouts:
                    raise ValueError(f"day={day} duplicate ordinary bout {pair}")
                if (east in participants or west in participants) and not is_playoff:
                    raise ValueError(f"day={day} duplicate participant")
                if any(rikishi in participant_divisions and participant_divisions[rikishi] != division for rikishi in (east, west)):
                    raise ValueError(f"day={day} participant appears across divisions")
                if not is_playoff:
                    ordinary_bouts.add(pair)
                participants.update((east, west))
                participant_divisions.update({east: division, west: division})
                appearances.update((east, west))
                if str(bout.get("kimarite", "")).strip() == "不戦":
                    if bout.get("winner") == "east":
                        permitted_absentee_overlap.add(west)
                    elif bout.get("winner") == "west":
                        permitted_absentee_overlap.add(east)
            for absentee in absentees:
                if not isinstance(absentee, dict):
                    raise ValueError(f"day={day} absentee must be an object")
                absentee_id = absentee.get("id")
                if isinstance(absentee_id, bool) or not isinstance(absentee_id, int) or absentee_id <= 0:
                    raise ValueError(f"day={day} absentee id must be a positive integer")
                if absentee_id in absentee_ids:
                    raise ValueError(f"day={day} duplicate absentee")
                absentee_ids.add(absentee_id)
        if len(unpublished_divisions) == 2:
            raise ValueError(f"day={day} published schedule must have matches")
        if unpublished_divisions and absentee_ids:
            raise ValueError(f"day={day} partial schedule must not infer absentees")
        precise_fusen_losers = {
            rikishi_id for rikishi_id in permitted_absentee_overlap
            if appearances[rikishi_id] == 1
        }
        illegal_overlap = (participants & absentee_ids) - precise_fusen_losers
        if illegal_overlap:
            raise ValueError(f"day={day} participant/absentee overlap: {sorted(illegal_overlap)}")


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        print(
            f"::warning::{name}={raw!r} is not an integer; falling back to {default}",
            file=sys.stderr,
        )
        return default


def _parse_iso_timestamp(value: str) -> datetime | None:
    """Return a timezone-aware datetime parsed from an ISO 8601 string.

    Returns None when the value is malformed. Both offset-bearing forms
    (``+09:00``) and the trailing ``Z`` form are accepted.
    """
    if not isinstance(value, str) or not value:
        return None
    candidate = value
    if candidate.endswith("Z"):
        candidate = candidate[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        # Treat naive timestamps as UTC so we can still compare against now().
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _check_updated_at_freshness(value: str, *, max_age_days: int, warn_age_days: int) -> str:
    """Return one of ``"ok"``, ``"warning"``, ``"stale"``, or ``"invalid"``.

    - ``"invalid"``: the value is not a parseable ISO 8601 timestamp.
    - ``"stale"``: age in days exceeds ``max_age_days`` (caller should fail).
    - ``"warning"``: age exceeds ``warn_age_days`` but not ``max_age_days``
      (caller should emit ``::warning::``).
    - ``"ok"``: within ``warn_age_days``.
    """
    parsed = _parse_iso_timestamp(value)
    if parsed is None:
        return "invalid"
    now = datetime.now(timezone.utc)
    age = now - parsed
    if age.days >= max_age_days:
        return "stale"
    if age.days >= warn_age_days:
        return "warning"
    return "ok"


def main(path: str = DEFAULT_PATH, *, skip_freshness: bool = False) -> int:
    payload_path = Path(path)
    if not payload_path.exists():
        print(f"torikumi.json not found at {payload_path}", file=sys.stderr)
        return 1

    try:
        data = json.loads(payload_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"torikumi.json is not valid JSON: {exc}", file=sys.stderr)
        return 1

    if not isinstance(data, dict):
        print("torikumi.json root must be an object", file=sys.stderr)
        return 1

    missing = [key for key in REQUIRED_KEYS if key not in data]
    if missing:
        print(f"missing keys in torikumi.json: {missing}", file=sys.stderr)
        return 1

    if not (data["updatedAt"] and data["resultUpdatedAt"] and data["scheduleUpdatedAt"]):
        print("torikumi timestamps must be non-empty", file=sys.stderr)
        return 1

    if skip_freshness:
        freshness = "ok" if _parse_iso_timestamp(data["updatedAt"]) is not None else "invalid"
    else:
        freshness = _check_updated_at_freshness(
            data["updatedAt"],
            max_age_days=_env_int("TORIKUMI_MAX_AGE_DAYS", DEFAULT_MAX_AGE_DAYS),
            warn_age_days=_env_int("TORIKUMI_WARN_AGE_DAYS", DEFAULT_WARN_AGE_DAYS),
        )
    if freshness == "invalid":
        print(
            f"torikumi.updatedAt is not a valid ISO 8601 timestamp: {data['updatedAt']!r}",
            file=sys.stderr,
        )
        return 1
    if freshness == "stale":
        max_age = _env_int("TORIKUMI_MAX_AGE_DAYS", DEFAULT_MAX_AGE_DAYS)
        print(
            f"torikumi.updatedAt is older than {max_age} days ({data['updatedAt']!r}); "
            "generator or schedule has been silent for too long",
            file=sys.stderr,
        )
        return 1
    if freshness == "warning":
        warn_age = _env_int("TORIKUMI_WARN_AGE_DAYS", DEFAULT_WARN_AGE_DAYS)
        print(
            f"::warning::torikumi.updatedAt is older than {warn_age} days "
            f"({data['updatedAt']!r}); consider verifying upstream data freshness",
            file=sys.stderr,
        )

    if not isinstance(data["bashoId"], int) or data["bashoId"] <= 0:
        print("torikumi bashoId must be a positive integer", file=sys.stderr)
        return 1

    if not isinstance(data["resultDays"], list) or not isinstance(data["scheduleDays"], list):
        print("torikumi day collections must be arrays", file=sys.stderr)
        return 1

    if len(data["resultDays"]) != EXPECTED_DAY_COUNT or len(data["scheduleDays"]) != EXPECTED_DAY_COUNT:
        print(
            f"torikumi archive day count must be {EXPECTED_DAY_COUNT} for "
            f"resultDays and scheduleDays",
            file=sys.stderr,
        )
        return 1

    try:
        validate_published_schedules(data)
    except (KeyError, TypeError, ValueError) as exc:
        print(f"invalid published schedule: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Validate public torikumi JSON.")
    parser.add_argument("path", nargs="?", default=DEFAULT_PATH)
    parser.add_argument("--skip-freshness", action="store_true", help="Skip stale timestamp failure for no-op runs")
    args = parser.parse_args()
    sys.exit(main(args.path, skip_freshness=args.skip_freshness))
