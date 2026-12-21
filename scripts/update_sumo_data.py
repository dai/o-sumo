import argparse
import html as html_lib
import json
import os
import random
import re
import sys
import tempfile
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode, urljoin
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

# For HTML parsing of profile pages
try:
    from html.parser import HTMLParser
except ImportError:
    HTMLParser = None

# Official pages are served on https://sumo.or.jp (no www). Some environments
# block or fail to resolve the www host, so keep requests on the apex domain.
# We still keep public links pointing at the historical www host to avoid
# churn in generated data unless we intentionally regenerate everything.
REQUEST_BASE_URL = "https://sumo.or.jp"
SITE_BASE_URL = "https://www.sumo.or.jp"
SUMO_OUTPUT = Path("app/lib/sumo-data.ts")
TORIKUMI_OUTPUT = Path("app/lib/torikumi-data.ts")
API_DIR = Path("public/api/v1")
RIKISHI_MATCHUPS_OUTPUT = API_DIR / "rikishi-matchups.json"
EXPECTED_RIKISHI_COUNT = {1: 42, 2: 28}
DIVISION_LABEL = {1: "幕内", 2: "十両"}
TORIKUMI_BOUT_LIMIT = {1: 21, 2: 14}
RESULT_DAYS = tuple(str(day) for day in range(1, 16))
DAY_LABEL = {
    1: "初日",
    2: "二日目",
    3: "三日目",
    4: "四日目",
    5: "五日目",
    6: "六日目",
    7: "七日目",
    8: "中日",
    9: "九日目",
    10: "十日目",
    11: "十一日目",
    12: "十二日目",
    13: "十三日目",
    14: "十四日目",
    15: "千秋楽",
}
WEEKDAY_JA = ("月", "火", "水", "木", "金", "土", "日")
JST = ZoneInfo("Asia/Tokyo")
TORIKUMI_SCOPES = ("all", "result", "schedule")
_BASHO_BANZUKE_CONTEXT: dict | None = None
ANNUAL_SCHEDULE_PATH = "/Admission/schedule/"
KANJI_DIGIT = {
    "〇": 0,
    "一": 1,
    "二": 2,
    "三": 3,
    "四": 4,
    "五": 5,
    "六": 6,
    "七": 7,
    "八": 8,
    "九": 9,
}


class MatchupDataError(ValueError):
    """Raised when official profile histories cannot form a safe matchup dataset."""


def post_json(path: str, payload: dict) -> dict:
    referer = f"{REQUEST_BASE_URL}/"
    cookie = ""
    torikumi_match = re.match(r"^/ResultData/torikumiAjax/(\d+)/(\d+)/$", path)
    hoshitori_match = re.match(r"^/ResultData/hoshitoriAjax/(\d+)/(\d+)/$", path)
    if torikumi_match:
        kakuzuke_id, day = torikumi_match.groups()
        referer = f"{REQUEST_BASE_URL}/ResultData/torikumi/{kakuzuke_id}/{day}/"
        cookie = "mischeief=OK"
    elif path.startswith("/ResultBanzuke/tableAjax/"):
        referer = f"{REQUEST_BASE_URL}/ResultBanzuke/table/"
        cookie = "and=mouse"
    elif hoshitori_match:
        kakuzuke_id, ew_flg = hoshitori_match.groups()
        referer = f"{REQUEST_BASE_URL}/ResultData/hoshitori/{kakuzuke_id}/{ew_flg}/"
        cookie = "game=cat"

    req = Request(
        f"{REQUEST_BASE_URL}{path}",
        data=urlencode(payload).encode("utf-8"),
        headers={
            # Updated to Chrome 131 (current stable as of 2026)
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "DNT": "1",
            "Origin": REQUEST_BASE_URL,
            "Pragma": "no-cache",
            "Referer": referer,
            "Sec-CH-UA": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
            "Sec-CH-UA-Mobile": "?0",
            "Sec-CH-UA-Platform": '"Windows"',
            "Sec-Fetch-Dest": "empty",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Site": "same-origin",
            "X-Requested-With": "XMLHttpRequest",
            **({"Cookie": cookie} if cookie else {}),
        },
        method="POST",
    )

    last_error: Exception | None = None
    # Retry with exponential backoff and jitter
    for attempt in range(4):  # Increased from 3 to 4 attempts
        try:
            with urlopen(req, timeout=30) as res:
                return json.loads(res.read().decode("utf-8"))
        except Exception as exc:
            last_error = exc
            if attempt == 3:  # Last attempt
                break
            # Exponential backoff: 2s, 4s, 8s with small random jitter
            base_delay = 2 ** (attempt + 1)  # 2, 4, 8 seconds
            jitter = random.uniform(0, 1)  # 0-1 second random jitter
            delay = base_delay + jitter
            time.sleep(delay)

    raise RuntimeError(f"API request failed after retries: path={path}, payload={payload}") from last_error


def extract_alt_text(html: str) -> str:
    if not html:
        return ""
    match = re.search(r'alt="([^"]+)"', html)
    if match:
        return match.group(1).strip()
    return ""


def extract_shikona_text(raw: str) -> str:
    if not raw:
        return ""
    alt = extract_alt_text(raw)
    if alt:
        return alt
    stripped = re.sub(r"<[^>]+>", "", raw)
    stripped = html_lib.unescape(stripped).replace("\u00a0", " ").replace("&nbsp;", " ")
    return re.sub(r"\s+", " ", stripped).strip()


def normalize_shikona(raw: str) -> str:
    return re.sub(r"\s+", "", html_lib.unescape(raw or ""))


def split_shikona(full_name: str) -> str:
    normalized = re.sub(r"\s+", " ", full_name.replace("\u3000", " ")).strip()
    if not normalized:
        return ""
    return normalized.split(" ")[0]


def normalize_day_head(raw: str) -> str:
    normalized = raw.replace("&nbsp;", " ").replace("\u00a0", " ")
    normalized = re.sub(r"\s+", " ", normalized).strip()
    match = re.match(r"^(.+?)\s+(.+)$", normalized)
    if not match:
        return normalized
    return f"{match.group(1)}： {match.group(2)}"


def extract_actual_date(day_head: str, fallback_year: int | None = None) -> date:
    gregorian = re.search(r"(\d{4})年(\d{1,2})月(\d{1,2})日", day_head)
    if gregorian:
        return date(int(gregorian.group(1)), int(gregorian.group(2)), int(gregorian.group(3)))
    match = re.search(r"(?:令和(\d+)年)?(\d+)月(\d+)日", day_head)
    if not match:
        raise ValueError(f"日付抽出失敗: {day_head}")
    gregorian_year = (int(match.group(1)) + 2018) if match.group(1) else fallback_year
    if gregorian_year is None:
        raise ValueError(f"年抽出失敗: {day_head}")
    month = int(match.group(2))
    day = int(match.group(3))
    return date(gregorian_year, month, day)


def extract_iso_date(day_head: str, gregorian_year: str) -> str:
    return extract_actual_date(day_head, int(gregorian_year)).isoformat()


def extract_iso_date_part(value: str) -> str:
    if not value:
        raise ValueError("missing updatedAt value; expected ISO date or datetime")
    return value[:10]


def current_timestamp_iso() -> str:
    return datetime.now(JST).replace(microsecond=0).isoformat()


def write_text_lf(path: Path, content: str) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(content)


def parse_japanese_number(raw: str) -> int:
    raw = raw.strip()
    if not raw:
        raise ValueError("empty japanese number")
    if raw.isdigit():
        return int(raw)
    if raw == "十":
        return 10
    if "十" in raw:
        left, _, right = raw.partition("十")
        left_value = KANJI_DIGIT[left] if left else 1
        right_value = KANJI_DIGIT[right] if right else 0
        return left_value * 10 + right_value
    total = 0
    for char in raw:
        if char not in KANJI_DIGIT:
            raise ValueError(f"unknown japanese numeral: {raw}")
        total = total * 10 + KANJI_DIGIT[char]
    return total


def parse_official_basho_key(raw: str) -> tuple[int, int] | None:
    match = re.fullmatch(
        r"(明治|大正|昭和|平成|令和)(元|[0-9〇一二三四五六七八九十]+)年"
        r"([0-9〇一二三四五六七八九十]+)月場所",
        str(raw).strip(),
    )
    if not match:
        return None
    era_start_year = {
        "明治": 1867,
        "大正": 1911,
        "昭和": 1925,
        "平成": 1988,
        "令和": 2018,
    }[match.group(1)]
    era_year = 1 if match.group(2) == "元" else parse_japanese_number(match.group(2))
    month = parse_japanese_number(match.group(3))
    return era_start_year + era_year, month


def extract_era_year_number(year_jp: str) -> int:
    match = re.search(r"令和([0-9〇一二三四五六七八九十]+)年", year_jp)
    if not match:
        raise ValueError(f"令和年の抽出に失敗しました: {year_jp}")
    return parse_japanese_number(match.group(1))


def safe_int(raw: object, default: int) -> int:
    try:
        return int(str(raw))
    except (TypeError, ValueError):
        return default


def build_day_head(day: int, actual_date: date) -> str:
    return (
        f"{DAY_LABEL.get(day, f'{day}日目')}： "
        f"{actual_date.year}年{actual_date.month}月{actual_date.day}日"
        f"({WEEKDAY_JA[actual_date.weekday()]})"
    )


def load_banzuke_context() -> dict:
    global _BASHO_BANZUKE_CONTEXT
    if _BASHO_BANZUKE_CONTEXT is not None:
        return _BASHO_BANZUKE_CONTEXT

    req = Request(
        f"{REQUEST_BASE_URL}/ResultBanzuke/table/",
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
        },
    )
    with urlopen(req, timeout=30) as res:
        html = res.read().decode("utf-8")

    basho_id_match = re.search(r'id="bashoId"\s+value="(\d+)"', html)
    if not basho_id_match:
        basho_id_match = re.search(r'value="(\d+)"\s+id="bashoId"', html)
    if not basho_id_match:
        raise RuntimeError("番付ページの bashoId を抽出できませんでした")

    _BASHO_BANZUKE_CONTEXT = {"basho_id": int(basho_id_match.group(1))}
    return _BASHO_BANZUKE_CONTEXT


SCHEDULE_MARKER = "場所 会場 前売り開始日 番付発表 初日 千秋楽"
SCHEDULE_ROW_BOUNDARY = re.compile(r"[一二三四五六七八九十]+月場所")
SCHEDULE_DATE = re.compile(r"令和\s*([0-9〇一二三四五六七八九十]+)年\s*(\d{1,2})/(\d{1,2})")


def extract_official_basho_start_date(html: str, year_jp: str, basho_name: str) -> date | None:
    """Return the opening day of one basho row in the official annual schedule.

    Each row lists the ticket sale date, the banzuke announcement date, the
    first day and the final day. The first two may belong to the previous era
    year, so every occurrence of the basho name is read as its own row window
    and the third date is accepted only when its era year matches ``year_jp``.
    """
    era_year = extract_era_year_number(year_jp)
    text = re.sub(r"<[^>]+>", " ", html)
    text = html_lib.unescape(text).replace("\u3000", " ")
    text = re.sub(r"\s+", " ", text).strip()
    marker_index = text.find(SCHEDULE_MARKER)
    if marker_index >= 0:
        text = text[marker_index:]

    for name_match in re.finditer(re.escape(basho_name), text):
        window_start = name_match.end()
        boundary = SCHEDULE_ROW_BOUNDARY.search(text, window_start)
        window = text[window_start : boundary.start() if boundary else len(text)]
        dates: list[date] = []
        for date_match in SCHEDULE_DATE.finditer(window):
            try:
                dates.append(
                    date(
                        2018 + parse_japanese_number(date_match.group(1)),
                        int(date_match.group(2)),
                        int(date_match.group(3)),
                    )
                )
            except ValueError:
                continue
        if len(dates) < 3:
            continue
        ticket_sale_date, banzuke_date, start_date = dates[:3]
        if start_date.year != era_year + 2018:
            continue
        if not ticket_sale_date <= banzuke_date <= start_date:
            continue
        return start_date
    return None


def load_official_basho_start_date(year_jp: str, basho_name: str) -> date | None:
    req = Request(
        f"{REQUEST_BASE_URL}{ANNUAL_SCHEDULE_PATH}",
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
        },
    )
    try:
        with urlopen(req, timeout=30) as res:
            html = res.read().decode("utf-8")
    except Exception as exc:
        print(
            f"[warn] official basho schedule fetch failed, using BashoInfo day fallback ({exc})",
            file=sys.stderr,
        )
        return None
    return extract_official_basho_start_date(html, year_jp, basho_name)


def determine_current_basho_day(start_date: date, today: date | None = None) -> int:
    target_day = today or datetime.now(JST).date()
    if target_day < start_date:
        return 0
    return max(1, min((target_day - start_date).days + 1, 15))


def infer_start_date_from_existing_torikumi(existing_torikumi: dict | None) -> date | None:
    if not existing_torikumi:
        return None
    for source_key in ("scheduleDays", "resultDays"):
        for day_entry in existing_torikumi.get(source_key, []):
            if safe_int(day_entry.get("day", 0), 0) != 1:
                continue
            path_date = str(day_entry.get("pathDate", ""))
            try:
                return datetime.strptime(path_date, "%Y%m%d").date()
            except ValueError:
                continue
    return None


def load_banzuke_meta(kakuzuke_id: int = 1) -> dict:
    context = load_banzuke_context()
    data = post_json(
        f"/ResultBanzuke/tableAjax/{kakuzuke_id}/1/",
        {"kakuzuke_id": str(kakuzuke_id), "basho_id": str(context["basho_id"]), "page": "1"},
    )
    if data.get("Result") != "1":
        raise RuntimeError(f"tableAjax failed for kakuzuke_id={kakuzuke_id}")
    return data


def make_schedule_daily_data(day_data: dict) -> dict:
    def clear_division(division_data: dict) -> dict:
        return {
            **division_data,
            "matches": [
                {
                    **match,
                    "kimarite": "未定",
                    "winner": None,
                }
                for match in division_data["matches"]
            ],
        }

    return {
        "makuuchi": clear_division(day_data["makuuchi"]),
        "juryo": clear_division(day_data["juryo"]),
    }


def build_archive_day(day_data: dict, gregorian_year: str, mode: str, status: str) -> dict:
    iso_date = extract_iso_date(day_data["makuuchi"]["dayHead"], gregorian_year)
    normalized = day_data if mode == "result" else make_schedule_daily_data(day_data)
    if status != "published":
        normalized = {
            "makuuchi": {
                **normalized["makuuchi"],
                "matches": [],
                # Keep already-known absentees visible even before the torikumi list is published.
                "absentees": list(normalized["makuuchi"].get("absentees", [])),
            },
            "juryo": {
                **normalized["juryo"],
                "matches": [],
                # Keep already-known absentees visible even before the torikumi list is published.
                "absentees": list(normalized["juryo"].get("absentees", [])),
            },
        }
    return {
        "day": int(day_data["makuuchi"]["day"]),
        "isoDate": iso_date,
        "pathDate": iso_date.replace("-", ""),
        "label": DAY_LABEL.get(int(day_data["makuuchi"]["day"]), f"{day_data['makuuchi']['day']}日目"),
        "dayHead": day_data["makuuchi"]["dayHead"],
        "status": status,
        "statusMessage": None if status == "published" else ("結果未更新" if mode == "result" else "取組予定未更新"),
        "data": normalized,
    }


def rank_title(rank: int, number: int) -> str:
    if rank == 100:
        return "横綱"
    if rank == 200:
        return "大関"
    if rank == 300:
        return "関脇"
    if rank == 400:
        return "小結"
    if rank == 500:
        return f"前頭{number}"
    if rank == 600:
        return f"十両{number}"
    return f"番付{rank}"


def make_result_marks(record: dict) -> list[str]:
    marks = []
    for day in RESULT_DAYS:
        day_data = record.get(day, {})
        alt = str(day_data.get("alt", ""))
        if "白" in alt or alt == "不戦勝":
            marks.append("win")
        elif "黒" in alt or alt == "不戦敗":
            marks.append("loss")
        elif alt == "やすみ":
            marks.append("draw")
    return marks


def load_hoshitori(kakuzuke_id: int) -> dict:
    data = post_json(
        f"/ResultData/hoshitoriAjax/{kakuzuke_id}/1/",
        {"kakuzuke_id": str(kakuzuke_id), "ew_flg": "1"},
    )
    if data.get("Result") != "1":
        raise RuntimeError(f"hoshitoriAjax failed for kakuzuke_id={kakuzuke_id}")
    return data


def build_rank_groups(kakuzuke_id: int) -> tuple[list[dict], dict]:
    banzuke = load_banzuke_meta(kakuzuke_id)

    table = sorted(banzuke.get("BanzukeTable", []), key=lambda item: int(item["banzuke_id"]) if item.get("rikishi_id") else 0)
    # Filter out empty/placeholder entries
    table = [item for item in table if item.get("rikishi_id")]
    expected = EXPECTED_RIKISHI_COUNT[kakuzuke_id]
    if len(table) != expected:
        raise ValueError(
            f"不完全データ: {DIVISION_LABEL[kakuzuke_id]} {len(table)}人/期待{expected}人"
        )

    hoshitori = load_hoshitori(kakuzuke_id)
    east_records = {int(item["rikishi_id"]): item for item in hoshitori["BanzukeTable"]["E"]}
    west_records = {int(item["rikishi_id"]): item for item in hoshitori["BanzukeTable"]["W"]}
    east_torikumi = hoshitori["TorikumiData"]["E"]
    west_torikumi = hoshitori["TorikumiData"]["W"]

    groups: dict[str, dict] = {}
    for entry in table:
        rikishi_id = int(entry["rikishi_id"])
        side = "east" if int(entry["ew"]) == 1 else "west"
        side_records = east_records if side == "east" else west_records
        side_torikumi = east_torikumi if side == "east" else west_torikumi
        h_record = side_records.get(rikishi_id)
        if not h_record:
            raise ValueError(f"星取表連携欠落: rikishi_id={rikishi_id}, side={side}")

        result_record = side_torikumi.get(str(rikishi_id), {})
        marks = make_result_marks(result_record)
        title = rank_title(int(entry["rank"]), int(entry["number"]))
        profile_url = f"{SITE_BASE_URL}/ResultRikishiData/profile/{rikishi_id}/"

        rikishi = {
            "id": rikishi_id,
            "name": split_shikona(entry.get("shikona", "")),
            "yomi": h_record.get("shikona_kana", ""),
            "rank": title,
            "side": side,
            "wins": int(result_record.get("won_number", 0)),
            "losses": int(result_record.get("lost_number", 0)),
            "draws": int(result_record.get("rest_number", 0)),
            "results": marks,
            "profileUrl": profile_url,
            "memo": "",
        }

        if not rikishi["name"] or not rikishi["yomi"]:
            raise ValueError(f"力士名または読みが欠落: rikishi_id={rikishi_id}")

        if title not in groups:
            groups[title] = {"title": title, "east": [], "west": []}
        groups[title][side].append(rikishi)

    ordered = sorted(
        groups.values(),
        key=lambda g: (
            1 if g["title"].startswith("横綱") else
            2 if g["title"].startswith("大関") else
            3 if g["title"].startswith("関脇") else
            4 if g["title"].startswith("小結") else
            5,
            int(re.sub(r"\D", "", g["title"]) or 0),
        ),
    )

    count = sum(len(g["east"]) + len(g["west"]) for g in ordered)
    if count != expected:
        raise ValueError(f"構築後人数不一致: {DIVISION_LABEL[kakuzuke_id]} {count}人/期待{expected}人")

    return ordered, banzuke


def build_profile_day_marks(result_days: list[dict]) -> tuple[list[int], dict[int, dict[str, str | None]]]:
    published_days = sorted(
        safe_int(day.get("day", 0), 0)
        for day in result_days
        if str(day.get("status", "")) == "published" and safe_int(day.get("day", 0), 0) > 0
    )
    unique_days = sorted(set(day for day in published_days if 1 <= day <= 15))
    day_marks: dict[int, dict[str, str | None]] = {}

    for archive_day in result_days:
        day = safe_int(archive_day.get("day", 0), 0)
        if day not in unique_days:
            continue
        if str(archive_day.get("status", "")) != "published":
            continue

        marks_for_day: dict[str, str | None] = {}
        day_data = archive_day.get("data", {})
        for division_key in ("makuuchi", "juryo"):
            division = day_data.get(division_key, {})
            for match in list(division.get("matches", [])):
                if match.get("isPlayoff") is True:
                    continue
                east_url = str(match.get("eastProfileUrl", ""))
                west_url = str(match.get("westProfileUrl", ""))
                winner = match.get("winner")
                if winner == "east":
                    if east_url:
                        marks_for_day[east_url] = "win"
                    if west_url:
                        marks_for_day[west_url] = "loss"
                elif winner == "west":
                    if east_url:
                        marks_for_day[east_url] = "loss"
                    if west_url:
                        marks_for_day[west_url] = "win"
                else:
                    if east_url:
                        marks_for_day[east_url] = None
                    if west_url:
                        marks_for_day[west_url] = None

            for absentee in list(division.get("absentees", [])):
                profile_url = str(absentee.get("profileUrl", ""))
                if profile_url and profile_url not in marks_for_day:
                    marks_for_day[profile_url] = "draw"

        day_marks[day] = marks_for_day

    return unique_days, day_marks


def apply_result_days_to_rank_groups(rank_groups: list[dict], result_days: list[dict]) -> None:
    published_days, day_marks = build_profile_day_marks(result_days)
    if not published_days:
        return

    for group in rank_groups:
        for side in ("east", "west"):
            for rikishi in list(group.get(side, [])):
                profile_url = str(rikishi.get("profileUrl", ""))
                marks: list[str | None] = []
                for day in published_days:
                    marks.append(day_marks.get(day, {}).get(profile_url))

                rikishi["results"] = marks
                rikishi["wins"] = sum(1 for mark in marks if mark == "win")
                rikishi["losses"] = sum(1 for mark in marks if mark == "loss")
                rikishi["draws"] = sum(1 for mark in marks if mark == "draw")


def parse_torikumi_match(raw: dict, division: str, bout_no: int) -> dict:
    east = raw.get("east") or {}
    west = raw.get("west") or {}
    judge = safe_int(raw.get("judge", 9), 9)
    kimarite = str(raw.get("technic_name", "")).strip()

    east_name = extract_shikona_text(str(east.get("shikona", ""))) or str(east.get("shikona_kana", ""))
    west_name = extract_shikona_text(str(west.get("shikona", ""))) or str(west.get("shikona_kana", ""))
    if not east_name and not west_name:
        raise ValueError("取組の東西名が欠落")

    winner = "east" if judge == 1 else "west" if judge == 2 else None
    if kimarite in {"", "&nbsp;"}:
        kimarite = "" if winner is None else "未定"
    east_id = safe_int(east.get("rikishi_id", 0), 0)
    west_id = safe_int(west.get("rikishi_id", 0), 0)

    parsed = {
        "division": division,
        "boutNo": bout_no,
        "eastName": east_name,
        "eastYomi": str(east.get("shikona_kana", "")),
        "eastEnglish": str(east.get("shikona_eng", "")),
        "eastRank": str(east.get("banzuke_name", "")),
        "eastProfileUrl": f"{SITE_BASE_URL}/ResultRikishiData/profile/{east_id}/" if east_id else "",
        "westName": west_name,
        "westYomi": str(west.get("shikona_kana", "")),
        "westEnglish": str(west.get("shikona_eng", "")),
        "westRank": str(west.get("banzuke_name", "")),
        "westProfileUrl": f"{SITE_BASE_URL}/ResultRikishiData/profile/{west_id}/" if west_id else "",
        "kimarite": kimarite,
        "winner": winner,
    }
    if raw.get("_isPlayoff") is True:
        parsed["isPlayoff"] = True
    return parsed


def extract_bout_no(raw: dict, fallback: int) -> int:
    for key in ("bout_no", "torikumi_no", "sumo_no", "match_no", "number", "no"):
        value = safe_int(raw.get(key), 0)
        if value > 0:
            return value
    return fallback


def _division_kaku_id(raw: dict) -> str | None:
    east = raw.get("east") or {}
    west = raw.get("west") or {}
    participant_kaku_ids = [
        kaku_id
        for kaku_id in (
            safe_int(east.get("kaku_id"), 0),
            safe_int(west.get("kaku_id"), 0),
        )
        if kaku_id > 0
    ]
    if not participant_kaku_ids:
        return None
    return str(min(participant_kaku_ids))


def _is_target_division(raw: dict, kakuzuke_id: int) -> bool:
    raw_kaku = _division_kaku_id(raw)
    if raw_kaku is None:
        return False
    return raw_kaku == str(kakuzuke_id)


def normalize_torikumi_collection(raw_collection: object) -> list[dict]:
    """Flatten the collection shapes returned by the official endpoint.

    Most days use an array for ``TorikumiData`` and ``FinalMuch``.  The
    senshuraku response can instead wrap either collection in an object (and a
    single playoff is sometimes returned as the object itself).  Iterating a
    dict directly only yields its keys, which made the whole day look
    unpublished.  Only objects with east/west participants are considered
    matches so metadata in a wrapper is ignored safely.
    """
    if isinstance(raw_collection, list):
        matches: list[dict] = []
        for item in raw_collection:
            matches.extend(normalize_torikumi_collection(item))
        return matches
    if not isinstance(raw_collection, dict):
        return []
    if "east" in raw_collection or "west" in raw_collection:
        if not isinstance(raw_collection.get("east"), dict) or not isinstance(raw_collection.get("west"), dict):
            raise ValueError("malformed bout candidate: east and west must be objects")
        return [raw_collection]

    matches = []
    for value in raw_collection.values():
        if isinstance(value, (list, dict)):
            matches.extend(normalize_torikumi_collection(value))
    return matches


def torikumi_match_identity(raw: dict) -> str:
    """Identify one official record, not merely a participant pairing."""
    return json.dumps(raw, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def merge_torikumi_raw_matches(data: dict, kakuzuke_id: int | None = None) -> list[tuple[int, dict]]:
    merged: list[tuple[int, dict]] = []
    seen_matches: set[str] = set()

    for collection_name in ("TorikumiData", "FinalMuch"):
        for raw in normalize_torikumi_collection(data.get(collection_name, [])):
            if kakuzuke_id is not None and not _is_target_division(raw, kakuzuke_id):
                continue
            identity = torikumi_match_identity(raw)
            if identity in seen_matches:
                continue
            seen_matches.add(identity)
            # The displayed bout numbers are normalized after parsing.  Use
            # the merged order here because FinalMuch may restart its local
            # numbering at one on senshuraku.
            merged.append((len(merged) + 1, {**raw, "_isPlayoff": collection_name == "FinalMuch"}))

    return merged


def load_torikumi_day(basho_id: int, day: int, kakuzuke_id: int) -> dict:
    payload = {
        "basho_id": str(basho_id),
        "kakuzuke_id": str(kakuzuke_id),
        "day": str(day),
    }
    data = post_json(f"/ResultData/torikumiAjax/{kakuzuke_id}/{day}/", payload)
    if data.get("Result") != "1":
        raise RuntimeError(f"torikumiAjax failed: kakuzuke_id={kakuzuke_id}, day={day}")

    try:
        merged_matches = merge_torikumi_raw_matches(data, kakuzuke_id=kakuzuke_id)
    except ValueError as exc:
        raise ValueError(
            f"day={day} division={DIVISION_LABEL[kakuzuke_id]} malformed official response: {exc}"
        ) from exc
    if not merged_matches:
        raw_collections = (data.get("TorikumiData"), data.get("FinalMuch"))
        if any(raw not in (None, [], {}) for raw in raw_collections):
            raise ValueError(f"取組データ解析失敗: {DIVISION_LABEL[kakuzuke_id]} day={day}")
        raise ValueError(f"取組データ未公開: {DIVISION_LABEL[kakuzuke_id]} day={day}")

    parsed = []
    parse_failures = 0
    for sequential_idx, (extracted_bout_no, match) in enumerate(merged_matches, start=1):
        try:
            parsed.append(parse_torikumi_match(match, DIVISION_LABEL[kakuzuke_id], sequential_idx))
        except Exception:
            parse_failures += 1

    if parse_failures:
        raise ValueError(
            f"取組データ解析失敗: {DIVISION_LABEL[kakuzuke_id]} day={day} "
            f"failed_rows={parse_failures}"
        )

    bout_limit = TORIKUMI_BOUT_LIMIT[kakuzuke_id]
    regular = [match for match in parsed if match.get("isPlayoff") is not True][:bout_limit]
    playoffs = [match for match in parsed if match.get("isPlayoff") is True]
    parsed = [{**match, "boutNo": idx} for idx, match in enumerate([*regular, *playoffs], start=1)]

    if not parsed:
        raise ValueError(f"取組データ解析失敗: {DIVISION_LABEL[kakuzuke_id]} day={day}")

    return {
        "day": day,
        "dayName": data.get("dayName", ""),
        "dayHead": normalize_day_head(str(data.get("dayHead", ""))),
        "division": DIVISION_LABEL[kakuzuke_id],
        "matches": parsed,
    }


def build_empty_division_day(day: int, actual_date: date, kakuzuke_id: int) -> dict:
    return {
        "day": day,
        "dayName": f"取組日 {DAY_LABEL.get(day, f'{day}日目')}",
        "dayHead": build_day_head(day, actual_date),
        "division": DIVISION_LABEL[kakuzuke_id],
        "matches": [],
    }


def build_placeholder_day(day: int, actual_date: date) -> dict:
    return {
        "makuuchi": build_empty_division_day(day, actual_date, 1),
        "juryo": build_empty_division_day(day, actual_date, 2),
    }


def try_load_torikumi_day(
    basho_id: int,
    day: int,
    kakuzuke_id: int,
    *,
    expected_unpublished: bool = False,
) -> dict | None:
    try:
        return load_torikumi_day(basho_id, day, kakuzuke_id)
    except ValueError as exc:
        message = str(exc)
        if expected_unpublished and message.startswith("取組データ未公開"):
            print(
                f"[info] torikumi not yet published: basho_id={basho_id}, day={day}, "
                f"division={DIVISION_LABEL[kakuzuke_id]}",
            )
            return None
        print(
            f"[warn] torikumi fetch failed: basho_id={basho_id}, day={day}, "
            f"division={DIVISION_LABEL[kakuzuke_id]} ({exc})",
            file=sys.stderr,
        )
        return TORIKUMI_FETCH_ERROR
    except Exception as exc:
        print(
            f"[warn] torikumi fetch failed: basho_id={basho_id}, day={day}, "
            f"division={DIVISION_LABEL[kakuzuke_id]} ({exc})",
            file=sys.stderr,
        )
        return TORIKUMI_FETCH_ERROR


TORIKUMI_FETCH_ERROR = object()


def requires_complete_schedule(scope: str) -> bool:
    return scope in {"schedule", "all"}


def resolve_basho_start_date(
    loaded_days: dict[int, dict[str, dict | None]],
    fallback_updated_at: str,
    fallback_day: int,
) -> date:
    fallback_year = None
    if fallback_updated_at:
        try:
            fallback_year = date.fromisoformat(extract_iso_date_part(fallback_updated_at)).year
        except ValueError:
            fallback_year = None

    inferred_start_dates = set()
    for day, divisions in loaded_days.items():
        reference = divisions["makuuchi"] or divisions["juryo"]
        if reference is None:
            continue
        try:
            actual_date = extract_actual_date(reference["dayHead"], fallback_year)
        except ValueError:
            continue
        inferred_start_dates.add(actual_date - timedelta(days=day - 1))

    if len(inferred_start_dates) == 1:
        return inferred_start_dates.pop()
    if inferred_start_dates:
        raise ValueError(f"開催初日を一意に特定できません: {sorted(inferred_start_dates)}")
    if fallback_updated_at:
        safe_day = max(1, min(fallback_day, 15))
        try:
            return date.fromisoformat(extract_iso_date_part(fallback_updated_at)) - timedelta(days=safe_day - 1)
        except ValueError:
            pass
    return datetime.now(JST).date()


def has_any_matches(day_data: dict) -> bool:
    return bool(day_data["makuuchi"]["matches"] or day_data["juryo"]["matches"])


def has_settled_matches(day_data: dict) -> bool:
    return any(
        match.get("winner") is not None
        for division in (day_data["makuuchi"], day_data["juryo"])
        for match in division["matches"]
    )


def load_local_banzuke_rikishi(kakuzuke_id: int) -> dict[int, dict]:
    division_key = {1: "makuuchi", 2: "juryo"}.get(kakuzuke_id)
    if not division_key:
        return {}
    banzuke_path = API_DIR / "banzuke.json"
    if not banzuke_path.exists():
        return {}
    try:
        payload = json.loads(banzuke_path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(
            f"[warn] local banzuke fallback failed for absentees: division={DIVISION_LABEL[kakuzuke_id]} ({exc})",
            file=sys.stderr,
        )
        return {}

    rikishi_map: dict[int, dict] = {}
    for row in payload.get(division_key, []):
        for side in ("east", "west"):
            for item in row.get(side, []):
                rikishi_id = safe_int(item.get("id"), 0)
                if rikishi_id <= 0:
                    continue
                profile_url = str(item.get("profileUrl") or f"{SITE_BASE_URL}/ResultRikishiData/profile/{rikishi_id}/")
                rikishi_map[rikishi_id] = {
                    "id": rikishi_id,
                    "name": str(item.get("name", "")),
                    "profileUrl": profile_url,
                }
    return rikishi_map


def load_division_rikishi(kakuzuke_id: int) -> dict[int, dict]:
    try:
        banzuke = load_banzuke_meta(kakuzuke_id)
    except Exception as exc:
        print(
            f"[warn] banzuke fetch failed for absentees: division={DIVISION_LABEL[kakuzuke_id]} ({exc})",
            file=sys.stderr,
        )
        return load_local_banzuke_rikishi(kakuzuke_id)
    rikishi_map: dict[int, dict] = {}
    for item in banzuke.get("BanzukeTable", []):
        rikishi_id = safe_int(item.get("rikishi_id"), 0)
        if rikishi_id <= 0:
            continue
        rikishi_map[rikishi_id] = {
            "id": rikishi_id,
            "name": split_shikona(str(item.get("shikona", ""))),
            "profileUrl": f"{SITE_BASE_URL}/ResultRikishiData/profile/{rikishi_id}/",
        }
    if not rikishi_map:
        return load_local_banzuke_rikishi(kakuzuke_id)
    return rikishi_map


def extract_rikishi_id_from_url(url: str) -> int:
    match = re.search(r"/profile/(\d+)/", url or "")
    if not match:
        return 0
    return safe_int(match.group(1), 0)


def collect_active_ids_from_division_day(division_day: dict) -> set[int]:
    active_ids = set()
    for match in division_day.get("matches", []):
        east_id = extract_rikishi_id_from_url(str(match.get("eastProfileUrl", "")))
        west_id = extract_rikishi_id_from_url(str(match.get("westProfileUrl", "")))
        if east_id:
            active_ids.add(east_id)
        if west_id:
            active_ids.add(west_id)
    return active_ids


def collect_active_ids_from_day(day_data: dict) -> set[int]:
    active_ids = set()
    for division_key in ("makuuchi", "juryo"):
        division_day = day_data.get(division_key)
        if isinstance(division_day, dict):
            active_ids |= collect_active_ids_from_division_day(division_day)
    return active_ids


def collect_fusen_loser_ids(division_day: dict) -> set[int]:
    loser_ids = set()
    for match in division_day.get("matches", []):
        if str(match.get("kimarite", "")).strip() != "不戦":
            continue
        winner = match.get("winner")
        loser_url = (
            str(match.get("westProfileUrl", "")) if winner == "east"
            else str(match.get("eastProfileUrl", "")) if winner == "west"
            else ""
        )
        loser_id = extract_rikishi_id_from_url(loser_url)
        if loser_id:
            loser_ids.add(loser_id)
    return loser_ids


def derive_absentees(
    division_day: dict,
    roster: dict[int, dict],
    day_active_ids: set[int] | None = None,
    cross_day_active_ids: set[int] | None = None,
) -> list[dict]:
    existing = division_day.get("absentees")
    if not list(division_day.get("matches", [])):
        if isinstance(existing, list):
            return existing
        return []
    if not roster:
        if isinstance(existing, list):
            return existing
        return []
    if day_active_ids is not None and len(day_active_ids) == 0:
        return []
    active_ids = collect_active_ids_from_division_day(division_day)
    if day_active_ids:
        active_ids |= day_active_ids
    if cross_day_active_ids:
        # JSA upstream sometimes publishes the schedule absentees list before
        # the bout result lands, leaving a stale fusen-loser entry behind.
        # Cross-day active ids (e.g. resultDays participants) prove the
        # schedule fusen loser actually fought elsewhere in the same day, so
        # they must NOT be reported as absentees. The validator's
        # `precise_fusen_losers` rule permits only `appearances == 1` fusen
        # losers, so the generator must align with that definition.
        active_ids |= cross_day_active_ids
    if not active_ids:
        return []

    # Exclude any rikishi that actually appeared in this division day's
    # matches (east/westProfileUrl). The set difference above already handles
    # this when active_ids is complete; this filter is a safety net against
    # upstream profileUrl parses that miss a participant.
    # The official result keeps both rikishi in a fusen bout. Treat its loser
    # as absent even though their profile id therefore appears in active_ids.
    fusen_loser_ids = collect_fusen_loser_ids(division_day)
    if cross_day_active_ids:
        # See comment above on cross-day active ids: a fusen loser who also
        # appeared in resultDays is no longer "absent", so strip them from
        # the fusen-loser set before re-adding them to absentees. We only
        # subtract the cross-day subset (not the full active_ids) so that
        # in-division fusen losers in the same bout stay in absentees —
        # "fought" and "absent" co-exist in the official schema for a
        # single fusen bout, and that semantics must be preserved.
        fusen_loser_ids -= cross_day_active_ids
    absent_ids = sorted((set(roster.keys()) - active_ids) | (fusen_loser_ids & set(roster.keys())))
    return [roster[rikishi_id] for rikishi_id in absent_ids]


def sanitize_division_day(division_day: dict, kakuzuke_id: int) -> dict:
    matches = sorted(
        list(division_day.get("matches", [])),
        key=lambda item: safe_int(item.get("boutNo"), 0),
    )
    bout_limit = TORIKUMI_BOUT_LIMIT[kakuzuke_id]
    regular = [match for match in matches if match.get("isPlayoff") is not True][:bout_limit]
    playoffs = [match for match in matches if match.get("isPlayoff") is True]
    normalized_matches = []
    for idx, match in enumerate([*regular, *playoffs], start=1):
        normalized_matches.append({**match, "boutNo": idx})
    return {
        **division_day,
        "matches": normalized_matches,
    }


def pick_existing_division_day(existing: dict | None, day: int, division: str, source_key: str) -> dict | None:
    if not existing:
        return None

    candidates = []
    for archive_day in existing.get(source_key, []):
        if int(archive_day.get("day", 0)) != day:
            continue
        day_data = archive_day.get("data", {})
        division_day = day_data.get(division)
        if isinstance(division_day, dict):
            candidates.append(division_day)

    if not candidates:
        return None

    return max(candidates, key=lambda item: len(item.get("matches", [])))


def determine_archive_statuses(
    day: int,
    today_day: int,
    result_day_data: dict,
    schedule_day_data: dict,
) -> tuple[str, str]:
    schedule_publish_limit = min(today_day + 1, 15)
    result_status = "published" if has_settled_matches(result_day_data) else "pending"
    schedule_status = "published" if (day <= schedule_publish_limit and has_any_matches(schedule_day_data)) else "pending"
    return result_status, schedule_status


def build_torikumi_dataset(
    basho_id: int,
    current_day: int,
    updated_at: str,
    existing: dict | None = None,
    *,
    fetch_days: set[int] | None = None,
    official_start_date: date | None = None,
    strict_fetch: bool = False,
    require_complete_schedule: bool = False,
) -> dict:
    rosters = {
        "makuuchi": load_division_rikishi(1),
        "juryo": load_division_rikishi(2),
    }
    loaded_days = {}
    unexpected_fetch_failures: list[tuple[int, int]] = []
    for day in range(1, 16):
        if fetch_days is not None and day not in fetch_days:
            loaded_days[day] = {"makuuchi": None, "juryo": None}
            continue
        if official_start_date is not None and current_day <= 0 and fetch_days is None:
            loaded_days[day] = {"makuuchi": None, "juryo": None}
            continue
        expected_unpublished = day > current_day
        makuuchi_day = try_load_torikumi_day(
                basho_id,
                day,
                1,
                expected_unpublished=expected_unpublished,
            )
        juryo_day = try_load_torikumi_day(
                basho_id,
                day,
                2,
                expected_unpublished=expected_unpublished,
            )
        if strict_fetch and not expected_unpublished:
            if makuuchi_day is None or makuuchi_day is TORIKUMI_FETCH_ERROR:
                unexpected_fetch_failures.append((day, 1))
            if juryo_day is None or juryo_day is TORIKUMI_FETCH_ERROR:
                unexpected_fetch_failures.append((day, 2))
        if require_complete_schedule:
            division_values = ((1, makuuchi_day), (2, juryo_day))
            errors = [k for k, value in division_values if value is TORIKUMI_FETCH_ERROR]
            published = [k for k, value in division_values if isinstance(value, dict) and bool(value.get("matches"))]
            missing = [k for k, value in division_values if value is None or (isinstance(value, dict) and not value.get("matches"))]
            # Future schedules are published separately for each division.
            # Only a successful empty response is unpublished; fetch/parse
            # errors must still stop publication, even for future days.
            if errors or (published and missing and not expected_unpublished):
                failed = errors + missing
                failure_text = ", ".join(f"day={day} division={DIVISION_LABEL[k]}" for k in failed)
                raise RuntimeError(f"incomplete official schedule fetch: {failure_text}")
        loaded_days[day] = {
            "makuuchi": None if makuuchi_day is TORIKUMI_FETCH_ERROR else makuuchi_day,
            "juryo": None if juryo_day is TORIKUMI_FETCH_ERROR else juryo_day,
        }

    if strict_fetch and unexpected_fetch_failures:
        failure_text = ", ".join(
            f"day={day} division={DIVISION_LABEL[kakuzuke_id]}"
            for day, kakuzuke_id in unexpected_fetch_failures
        )
        raise RuntimeError(f"strict torikumi fetch check failed: {failure_text}")

    start_date = official_start_date or resolve_basho_start_date(loaded_days, updated_at, current_day)
    current_timestamp = current_timestamp_iso()
    today_day = max(0, min(current_day, 15))
    observed_settled_day = 0
    observed_any_match_day = 0
    for day in range(1, 16):
        loaded_makuuchi = loaded_days[day]["makuuchi"] or {"matches": []}
        loaded_juryo = loaded_days[day]["juryo"] or {"matches": []}
        loaded_day_data = {"makuuchi": loaded_makuuchi, "juryo": loaded_juryo}
        if has_settled_matches(loaded_day_data):
            observed_settled_day = day
        if has_any_matches(loaded_day_data):
            observed_any_match_day = day
    effective_today_day = max(today_day, observed_settled_day, observed_any_match_day)
    gregorian_year = str(start_date.year)

    result_days = []
    schedule_days = []

    for day in range(1, 16):
        actual_date = start_date + timedelta(days=day - 1)
        placeholder = build_placeholder_day(day, actual_date)
        schedule_publish_limit = min(effective_today_day + 1, 15)
        allow_result_existing = day <= effective_today_day
        allow_schedule_existing = day <= schedule_publish_limit

        existing_result_makuuchi = pick_existing_division_day(existing, day, "makuuchi", "resultDays") if allow_result_existing else None
        existing_result_juryo = pick_existing_division_day(existing, day, "juryo", "resultDays") if allow_result_existing else None
        existing_schedule_makuuchi = pick_existing_division_day(existing, day, "makuuchi", "scheduleDays") if allow_schedule_existing else None
        existing_schedule_juryo = pick_existing_division_day(existing, day, "juryo", "scheduleDays") if allow_schedule_existing else None

        # Keep result/schedule fallbacks separated so scope updates cannot cross-contaminate day states.
        result_makuuchi = loaded_days[day]["makuuchi"] or existing_result_makuuchi or placeholder["makuuchi"]
        result_juryo = loaded_days[day]["juryo"] or existing_result_juryo or placeholder["juryo"]
        schedule_makuuchi = loaded_days[day]["makuuchi"] or existing_schedule_makuuchi or placeholder["makuuchi"]
        schedule_juryo = loaded_days[day]["juryo"] or existing_schedule_juryo or placeholder["juryo"]

        result_makuuchi = sanitize_division_day(result_makuuchi, 1)
        result_juryo = sanitize_division_day(result_juryo, 2)
        schedule_makuuchi = sanitize_division_day(schedule_makuuchi, 1)
        schedule_juryo = sanitize_division_day(schedule_juryo, 2)

        result_day_data = {
            "makuuchi": result_makuuchi,
            "juryo": result_juryo,
        }
        schedule_day_data = {
            "makuuchi": schedule_makuuchi,
            "juryo": schedule_juryo,
        }
        result_active_ids = collect_active_ids_from_day(result_day_data)
        schedule_active_ids = collect_active_ids_from_day(schedule_day_data)
        # Cross-division bouts may still be unpublished. Until both divisions
        # have matches, roster-minus-participants cannot identify absentees.
        result_complete = all(division.get("matches") for division in result_day_data.values())
        schedule_complete = all(division.get("matches") for division in schedule_day_data.values())

        # Synchronize dayHead across both divisions using the calculated actual_date.
        canonical_day_head = build_day_head(day, actual_date)
        result_makuuchi = {
            **result_makuuchi,
            "dayHead": canonical_day_head,
            "absentees": derive_absentees(result_makuuchi, rosters["makuuchi"], result_active_ids) if result_complete else [],
        }
        result_juryo = {
            **result_juryo,
            "dayHead": canonical_day_head,
            "absentees": derive_absentees(result_juryo, rosters["juryo"], result_active_ids) if result_complete else [],
        }
        schedule_makuuchi = {
            **schedule_makuuchi,
            "dayHead": canonical_day_head,
            "absentees": derive_absentees(
                schedule_makuuchi, rosters["makuuchi"], schedule_active_ids, result_active_ids,
            ) if schedule_complete else [],
        }
        schedule_juryo = {
            **schedule_juryo,
            "dayHead": canonical_day_head,
            "absentees": derive_absentees(
                schedule_juryo, rosters["juryo"], schedule_active_ids, result_active_ids,
            ) if schedule_complete else [],
        }

        result_day_data = {
            "makuuchi": result_makuuchi,
            "juryo": result_juryo,
        }
        schedule_day_data = {
            "makuuchi": schedule_makuuchi,
            "juryo": schedule_juryo,
        }
        result_status, schedule_status = determine_archive_statuses(day, effective_today_day, result_day_data, schedule_day_data)

        result_days.append(build_archive_day(result_day_data, gregorian_year, "result", result_status))
        schedule_days.append(build_archive_day(schedule_day_data, gregorian_year, "schedule", schedule_status))

    latest_result_day = max(
        (safe_int(day.get("day", 0), 0) for day in result_days if str(day.get("status", "")) == "published"),
        default=0,
    )
    latest_result_day = max(0, min(latest_result_day, 15))
    latest_schedule_day = max(
        (safe_int(day.get("day", 0), 0) for day in schedule_days if str(day.get("status", "")) == "published"),
        default=0,
    )
    latest_schedule_day = max(0, min(latest_schedule_day, 15))
    effective_schedule_day = min(latest_schedule_day, latest_result_day + 1) if latest_schedule_day else 0
    effective_schedule_day = max(0, min(effective_schedule_day, 15))

    today_data = next((day["data"] for day in result_days if int(day.get("day", 0)) == latest_result_day), None) if latest_result_day else None
    tomorrow_data = next((day["data"] for day in schedule_days if int(day.get("day", 0)) == effective_schedule_day), None) if effective_schedule_day else None

    return {
        "updatedAt": current_timestamp,
        "resultUpdatedAt": current_timestamp,
        "scheduleUpdatedAt": current_timestamp,
        "today": today_data,
        "tomorrow": tomorrow_data,
        "resultDays": result_days,
        "scheduleDays": schedule_days,
    }


def load_existing_torikumi_json() -> dict | None:
    path = API_DIR / "torikumi.json"
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def load_existing_banzuke_rank_groups() -> tuple[list[dict] | None, list[dict] | None]:
    path = API_DIR / "banzuke.json"
    if not path.exists():
        return None, None
    payload = json.loads(path.read_text(encoding="utf-8"))
    makuuchi = payload.get("makuuchi")
    juryo = payload.get("juryo")
    if isinstance(makuuchi, list) and isinstance(juryo, list):
        return makuuchi, juryo
    return None, None


def resolve_torikumi_fetch_days(
    *,
    torikumi_only: bool,
    scope: str,
    current_day: int,
    existing_torikumi: dict | None,
) -> set[int] | None:
    if not torikumi_only:
        return None
    if scope == "result" and existing_torikumi and current_day > 0:
        return {max(1, current_day - 1), current_day}
    if scope == "schedule":
        if current_day <= 0:
            return {1}
        # A schedule-only refresh only needs the current day's card and the
        # next card once it has been announced.  Re-fetching all 15 days can
        # exhaust the workflow's retry window before it reaches the newly
        # published card, especially on senshuraku.
        return {current_day, min(current_day + 1, 15)}
    return None


def build_torikumi_meta_fallback(existing: dict) -> dict:
    result_days = list(existing.get("resultDays", []) or [])
    schedule_days = list(existing.get("scheduleDays", []) or [])

    month_key = ""
    if result_days:
        month_key = str(result_days[0].get("pathDate", ""))[:6]
    elif schedule_days:
        month_key = str(schedule_days[0].get("pathDate", ""))[:6]
    # The official API uses a sequential numeric id (for example 636), not the
    # YYYYMM archive key.  Keep that id in the generated payload so a temporary
    # banzuke endpoint failure does not turn requests into basho_id=202607.
    basho_id = safe_int(existing.get("bashoId", 0), 0)
    if basho_id <= 0:
        raise RuntimeError(
            "existing torikumi data has no valid bashoId; "
            f"cannot build metadata fallback for archive {month_key or 'unknown'}"
        )

    updated_at = str(existing.get("updatedAt", "")) or current_timestamp_iso()
    current_day = 1
    try:
        updated_date = extract_iso_date_part(updated_at)
    except Exception:
        updated_date = ""

    if updated_date:
        for archive_day in result_days or schedule_days:
            if str(archive_day.get("isoDate", "")) == updated_date:
                current_day = safe_int(archive_day.get("day", 0), current_day)
                break

    if current_day <= 0:
        published_result_days = [
            safe_int(day.get("day", 0), 0)
            for day in result_days
            if str(day.get("status", "")) == "published"
        ]
        current_day = max(published_result_days) if published_result_days else 1

    current_day = max(1, min(current_day, 15))
    return {
        "basho_name": str(existing.get("bashoName", "")),
        "year_jp": str(existing.get("year", "")),
        "BashoInfo": {
            "basho_id": basho_id,
            "day": current_day,
            "today": updated_at,
        },
    }


def archive_days_month_key(days: list[dict] | None) -> str:
    if not days:
        return ""
    first_day = days[0] or {}
    path_date = str(first_day.get("pathDate", ""))
    if len(path_date) >= 6:
        return path_date[:6]
    iso_date = str(first_day.get("isoDate", ""))
    if len(iso_date) >= 7:
        return iso_date[:7].replace("-", "")
    return ""


def apply_torikumi_scope(dataset: dict, scope: str, existing: dict | None = None) -> dict:
    if scope == "all":
        return dataset

    existing = existing or {}
    merged = dict(dataset)
    result_updated_at = dataset["resultUpdatedAt"]
    schedule_updated_at = dataset["scheduleUpdatedAt"]
    dataset_month_key = archive_days_month_key(dataset.get("scheduleDays")) or archive_days_month_key(dataset.get("resultDays"))
    existing_result_month_key = archive_days_month_key(existing.get("resultDays"))
    existing_schedule_month_key = archive_days_month_key(existing.get("scheduleDays"))

    if scope == "result":
        if existing_schedule_month_key and existing_schedule_month_key == dataset_month_key:
            merged["scheduleDays"] = existing.get("scheduleDays", dataset["scheduleDays"])
            merged["tomorrow"] = existing.get("tomorrow", dataset.get("tomorrow"))
            schedule_updated_at = existing.get("scheduleUpdatedAt") or existing.get("updatedAt") or schedule_updated_at
        candidate_has_published_results = any(
            str(day.get("status", "")) == "published"
            for day in dataset.get("resultDays", [])
        )
        if (
            not candidate_has_published_results
            and existing_result_month_key
            and existing_result_month_key == dataset_month_key
        ):
            merged["resultDays"] = existing.get("resultDays", dataset["resultDays"])
            merged["today"] = existing.get("today", dataset.get("today"))
            result_updated_at = existing.get("resultUpdatedAt") or existing.get("updatedAt") or result_updated_at
    elif scope == "schedule":
        if existing_result_month_key and existing_result_month_key == dataset_month_key:
            merged["resultDays"] = existing.get("resultDays", dataset["resultDays"])
            merged["today"] = existing.get("today", dataset.get("today"))
            result_updated_at = existing.get("resultUpdatedAt") or existing.get("updatedAt") or result_updated_at
    else:
        raise ValueError(f"unsupported torikumi scope: {scope}")

    merged["resultUpdatedAt"] = result_updated_at
    merged["scheduleUpdatedAt"] = schedule_updated_at
    merged["updatedAt"] = max(result_updated_at, schedule_updated_at)
    return merged


TORIKUMI_TIMESTAMP_KEYS = {"updatedAt", "resultUpdatedAt", "scheduleUpdatedAt"}


def strip_torikumi_timestamps(value: object) -> object:
    if isinstance(value, dict):
        return {
            key: strip_torikumi_timestamps(inner)
            for key, inner in value.items()
            if key not in TORIKUMI_TIMESTAMP_KEYS
        }
    if isinstance(value, list):
        return [strip_torikumi_timestamps(item) for item in value]
    return value


def build_torikumi_public_payload(torikumi_dataset: dict, year_jp: str, basho_name: str) -> dict:
    """Build the canonical public torikumi payload that gets written to torikumi.json.

    Both the writer and the no-op comparator must use this same builder so a
    re-fetch with no substantive change produces a byte-identical output and
    no skip-eligible PR.  bashoId is taken from the dataset (set by main from
    banzuke metadata); bashoName/year are supplied externally because
    build_torikumi_dataset does not own those fields.
    """
    return {
        "bashoId": torikumi_dataset["bashoId"],
        "bashoName": basho_name,
        "year": year_jp,
        "updatedAt": torikumi_dataset["updatedAt"],
        "resultUpdatedAt": torikumi_dataset["resultUpdatedAt"],
        "scheduleUpdatedAt": torikumi_dataset["scheduleUpdatedAt"],
        "today": torikumi_dataset["today"],
        "tomorrow": torikumi_dataset["tomorrow"],
        "resultDays": torikumi_dataset["resultDays"],
        "scheduleDays": torikumi_dataset["scheduleDays"],
    }


def has_substantive_torikumi_diff(
    candidate: dict,
    existing: dict | None,
    *,
    year_jp: str,
    basho_name: str,
) -> bool:
    if existing is None:
        return True
    candidate_payload = strip_torikumi_timestamps(
        build_torikumi_public_payload(candidate, year_jp, basho_name)
    )
    existing_subset = {
        key: existing[key]
        for key in (
            "bashoId",
            "bashoName",
            "year",
            "today",
            "tomorrow",
            "resultDays",
            "scheduleDays",
        )
        if key in existing
    }
    return candidate_payload != strip_torikumi_timestamps(existing_subset)


def preserve_torikumi_timestamps_if_unchanged(
    candidate: dict,
    existing: dict | None,
    *,
    year_jp: str,
    basho_name: str,
) -> tuple[dict, bool]:
    if has_substantive_torikumi_diff(
        candidate, existing, year_jp=year_jp, basho_name=basho_name
    ):
        return candidate, True

    assert existing is not None
    merged = dict(candidate)
    result_updated_at = str(existing.get("resultUpdatedAt") or existing.get("updatedAt") or merged.get("resultUpdatedAt") or "")
    schedule_updated_at = str(existing.get("scheduleUpdatedAt") or existing.get("updatedAt") or merged.get("scheduleUpdatedAt") or "")
    updated_at = str(existing.get("updatedAt") or max(result_updated_at, schedule_updated_at))
    merged["resultUpdatedAt"] = result_updated_at
    merged["scheduleUpdatedAt"] = schedule_updated_at
    merged["updatedAt"] = updated_at
    return merged, False


def write_sumo_data(makuuchi: list[dict], juryo: list[dict]) -> None:
    content = f"""export interface Rikishi {{
  id: number;
  name: string;
  yomi: string;
  rank: string;
  side: 'east' | 'west';
  wins?: number;
  losses?: number;
  draws?: number;
  results?: ('win' | 'loss' | 'draw' | null)[];
  profileUrl: string;
  memo?: string;
}}

export interface RankGroup {{
  title: string;
  east: Rikishi[];
  west: Rikishi[];
}}

export const makuuchiData: RankGroup[] = {json.dumps(makuuchi, ensure_ascii=False, indent=2)};

export const juryo: RankGroup[] = {json.dumps(juryo, ensure_ascii=False, indent=2)};
"""
    write_text_lf(SUMO_OUTPUT, content)


def write_torikumi_data(dataset: dict, year_jp: str, basho_name: str) -> None:
    content = f"""export interface TorikumiMatch {{
  division: '幕内' | '十両';
  boutNo: number;
  eastName: string;
  eastYomi: string;
  eastEnglish: string;
  eastRank: string;
  eastProfileUrl: string;
  westName: string;
  westYomi: string;
  westEnglish: string;
  westRank: string;
  westProfileUrl: string;
  kimarite: string;
  winner?: 'east' | 'west' | null;
  isPlayoff?: true;
}}

export interface TorikumiDivisionDay {{
  day: number;
  dayName: string;
  dayHead: string;
  division: '幕内' | '十両';
  absentees?: Array<{{
    id: number;
    name: string;
    profileUrl: string;
  }}>;
  matches: TorikumiMatch[];
}}

export interface TorikumiDailyData {{
  makuuchi: TorikumiDivisionDay;
  juryo: TorikumiDivisionDay;
}}

export interface TorikumiArchiveDay {{
  day: number;
  isoDate: string;
  pathDate: string;
  label: string;
  dayHead: string;
  status: 'published' | 'pending';
  statusMessage?: string | null;
  data: TorikumiDailyData;
}}

export interface TorikumiDataSet {{
  bashoId?: number;
  bashoName: string;
  year: string;
  updatedAt: string;
  resultUpdatedAt: string;
  scheduleUpdatedAt: string;
  today?: TorikumiDailyData | null;
  tomorrow?: TorikumiDailyData | null;
  resultDays?: TorikumiArchiveDay[];
  scheduleDays?: TorikumiArchiveDay[];
}}

export const torikumiData: TorikumiDataSet = {json.dumps({
        "bashoId": dataset["bashoId"],
        "bashoName": basho_name,
        "year": year_jp,
        "updatedAt": dataset["updatedAt"],
        "resultUpdatedAt": dataset["resultUpdatedAt"],
        "scheduleUpdatedAt": dataset["scheduleUpdatedAt"],
        "today": dataset["today"],
        "tomorrow": dataset["tomorrow"],
        "resultDays": dataset["resultDays"],
        "scheduleDays": dataset["scheduleDays"],
    }, ensure_ascii=False, indent=2)};

export const torikumiArchive = {{
  bashoName: torikumiData.bashoName,
  year: torikumiData.year,
  updatedAt: torikumiData.updatedAt,
  resultUpdatedAt: torikumiData.resultUpdatedAt,
  scheduleUpdatedAt: torikumiData.scheduleUpdatedAt,
  resultDays: torikumiData.resultDays ?? [],
  scheduleDays: torikumiData.scheduleDays ?? [],
}};

export const torikumiMonthKey = torikumiArchive.scheduleDays[0]?.pathDate.slice(0, 6)
  ?? torikumiArchive.resultDays[0]?.pathDate.slice(0, 6)
  ?? '202603';

export const banzukePath = `/${{torikumiMonthKey}}-banzuke`;
"""
    write_text_lf(TORIKUMI_OUTPUT, content)


def write_api_json(
    torikumi_dataset: dict,
    year_jp: str,
    basho_name: str,
    makuuchi: list[dict] | None = None,
    juryo: list[dict] | None = None,
    *,
    write_torikumi_json: bool = True,
) -> None:
    API_DIR.mkdir(parents=True, exist_ok=True)
    if makuuchi is not None and juryo is not None:
        banzuke_json = {
            "bashoName": basho_name,
            "year": year_jp,
            "updatedAt": torikumi_dataset["updatedAt"],
            "makuuchi": makuuchi,
            "juryo": juryo,
        }
        write_text_lf(API_DIR / "banzuke.json", json.dumps(banzuke_json, ensure_ascii=False, indent=2))

    if write_torikumi_json:
        torikumi_json = build_torikumi_public_payload(torikumi_dataset, year_jp, basho_name)
        write_text_lf(API_DIR / "torikumi.json", json.dumps(torikumi_json, ensure_ascii=False, indent=2))


# Profile page parser for extracting rikishi details from HTML
class ProfileParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.photo_url = ""
        self.birth_date = ""
        self.height = 0
        self.weight = 0
        self.shusshin = ""
        self.debut = ""
        self.career_wins = 0
        self.career_losses = 0
        self.career_draws = 0
        self.in_photo_img = False
        self.current_alt = ""
        self.current_data_label = ""
        self.capture_photo = False
        self.og_image = ""
        self.shikona_history: list[str] = []
        self.shikona_by_place: dict[str, str] = {}
        self.bout_history: list[dict] = []
        self._bout_by_identity: dict[tuple[str, int], dict] = {}
        self._history_table_depth = 0
        self._history_row: list[dict] | None = None
        self._history_cell: dict | None = None
        self._pending_history_results: tuple[str, list[str]] | None = None

    def handle_starttag(self, tag, attrs):
        attrs_dict = dict(attrs)
        class_names = str(attrs_dict.get("class", "")).split()
        if tag == "table" and self._history_table_depth:
            self._history_table_depth += 1
        elif tag == "table" and "main" in class_names:
            self._history_table_depth = 1
        elif self._history_table_depth and tag == "tr":
            self._history_row = []
        elif self._history_table_depth and tag in {"td", "th"} and self._history_row is not None:
            self._history_cell = {
                "classes": class_names,
                "text": [],
                "alts": [],
            }

        if tag == "meta":
            prop = attrs_dict.get("property", "")
            if prop == "og:image":
                self.og_image = attrs_dict.get("content", "")
        elif tag == "img":
            # Look for profile photo
            src = attrs_dict.get("src", "")
            alt = attrs_dict.get("alt", "")
            if "profile" in src.lower() or "rikishi" in src.lower():
                self.photo_url = src
            if alt:
                self.current_alt = alt
            if self._history_cell is not None:
                self._history_cell["alts"].append(alt.strip())

    def handle_endtag(self, tag):
        if not self._history_table_depth:
            return
        if tag in {"td", "th"} and self._history_cell is not None and self._history_row is not None:
            self._history_row.append(self._history_cell)
            self._history_cell = None
        elif tag == "tr" and self._history_row is not None:
            self._consume_history_row(self._history_row)
            self._history_row = None
            self._history_cell = None
        elif tag == "table":
            self._history_table_depth -= 1
            if not self._history_table_depth:
                self._pending_history_results = None

    def handle_data(self, data):
        data = data.strip()
        if not data:
            return
        if self._history_cell is not None:
            self._history_cell["text"].append(data)
        # Parse table data labels
        if data == "しこ名履歴":
            self.current_data_label = "shikona"
        elif data in {"生年月日", "誕生日"}:
            self.current_data_label = "birth"
        elif data == "身長":
            self.current_data_label = "height"
        elif data == "体重":
            self.current_data_label = "weight"
        elif data in {"出身地", "出身"}:
            self.current_data_label = "shusshin"
        elif data == "初土俵":
            self.current_data_label = "debut"
        elif data in {"通算成績", "生涯戦歴"}:
            self.current_data_label = "career"
        elif self.current_data_label:
            if self.current_data_label == "shikona":
                self.shikona_history = [
                    name
                    for name in (
                        normalize_shikona(part)
                        for part in re.split(r"\s*(?:→|⇒|->)\s*", data)
                    )
                    if name
                ]
                self.current_data_label = ""
            elif self.current_data_label == "birth":
                self.birth_date = data
                self.current_data_label = ""
            elif self.current_data_label == "height":
                match = re.search(r"\d+", data)
                if match:
                    self.height = int(match.group())
                self.current_data_label = ""
            elif self.current_data_label == "weight":
                match = re.search(r"\d+", data)
                if match:
                    self.weight = int(match.group())
                self.current_data_label = ""
            elif self.current_data_label == "shusshin":
                self.shusshin = data
                self.current_data_label = ""
            elif self.current_data_label == "debut":
                self.debut = data
                self.current_data_label = ""
            elif self.current_data_label == "career":
                # Parse win/loss/draw from "XXX勝XXX敗XX休" format
                wins_match = re.search(r"(\d+)勝", data)
                losses_match = re.search(r"(\d+)敗", data)
                draws_match = re.search(r"(\d+)休", data)
                if wins_match:
                    self.career_wins = int(wins_match.group(1))
                if losses_match:
                    self.career_losses = int(losses_match.group(1))
                if draws_match:
                    self.career_draws = int(draws_match.group(1))
                self.current_data_label = ""

    def _consume_history_row(self, cells: list[dict]) -> None:
        player_index = next(
            (index for index, cell in enumerate(cells) if "player" in cell["classes"]),
            None,
        )
        if player_index is not None:
            player_text = cells[player_index]["text"]
            place_index = next(
                (index for index, text in enumerate(player_text) if text.endswith("場所")),
                None,
            )
            place = player_text[place_index] if place_index is not None else ""
            if place and place_index is not None and len(player_text) > place_index + 2:
                place_shikona = normalize_shikona(split_shikona(player_text[place_index + 2]))
                existing_shikona = self.shikona_by_place.get(place)
                if existing_shikona is not None and existing_shikona != place_shikona:
                    raise MatchupDataError(f"Conflicting profile shikona for {place}")
                if place_shikona:
                    self.shikona_by_place[place] = place_shikona
            outcomes = []
            for cell in cells[player_index + 1:]:
                alt = next((value for value in cell["alts"] if value), "")
                outcomes.append(alt)
            self._pending_history_results = (place, outcomes)
            return

        if self._pending_history_results is None:
            return
        place, outcomes = self._pending_history_results
        self._pending_history_results = None
        for day, (cell, raw_outcome) in enumerate(zip(cells, outcomes), start=1):
            if raw_outcome == "白丸":
                outcome = "win"
            elif raw_outcome == "黒丸":
                outcome = "loss"
            else:
                continue
            opponent = normalize_shikona("".join(cell["text"]))
            if not place or not opponent:
                continue
            bout = {
                "place": place,
                "day": day,
                "opponent": opponent,
                "outcome": outcome,
            }
            identity = (place, day)
            existing = self._bout_by_identity.get(identity)
            if existing is not None and existing != bout:
                raise MatchupDataError(f"Conflicting duplicate profile bout: {place} day {day}")
            if existing is None:
                self._bout_by_identity[identity] = bout
                self.bout_history.append(bout)


def fetch_profile_html(rikishi_id: int) -> str | None:
    """Fetch profile page HTML from sumo.or.jp"""
    url = f"{REQUEST_BASE_URL}/ResultRikishiData/profile/{rikishi_id}/"
    req = Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "text/html,application/xhtml+xml,*/*",
        },
    )
    for attempt in range(3):
        try:
            with urlopen(req, timeout=30) as res:
                return res.read().decode("utf-8")
        except Exception as exc:
            if attempt == 2:
                print(f"[warn] Failed to fetch profile {rikishi_id}: {exc}", file=sys.stderr)
                return None
            time.sleep(1.5 * (attempt + 1))
    return None


def parse_profile_html(html: str) -> dict | None:
    """Parse profile HTML and extract rikishi details"""
    if not HTMLParser:
        return None
    parser = ProfileParser()
    try:
        parser.feed(html)
    except Exception as exc:
        print(f"[warn] Failed to parse profile HTML: {exc}", file=sys.stderr)
        return None

    # Prefer og:image, fallback to img tag found
    photo_url = parser.og_image or parser.photo_url

    result = {
        "birthDate": parser.birth_date,
        "height": parser.height,
        "weight": parser.weight,
        "shusshin": parser.shusshin,
        "debut": parser.debut,
        "careerStats": {
            "wins": parser.career_wins,
            "losses": parser.career_losses,
            "draws": parser.career_draws,
        },
        "photoUrl": photo_url,
        "shikonaHistory": parser.shikona_history,
        "shikonaByPlace": parser.shikona_by_place,
        "boutHistory": parser.bout_history,
    }

    # Only return if we got some meaningful data
    if any([parser.birth_date, parser.height, parser.weight, parser.shusshin, parser.debut, photo_url]):
        return result
    return None


def load_rikishi_profile(rikishi_id: int) -> dict | None:
    """Load complete profile for a single rikishi"""
    html = fetch_profile_html(rikishi_id)
    if not html:
        return None
    return parse_profile_html(html)


def active_alias_demonstrably_absent_at_place(
    rikishi_id: int,
    alias: str,
    place: str,
    profiles: dict[int, dict],
) -> bool:
    profile = profiles[rikishi_id]
    shikona_by_place = profile.get("shikonaByPlace", {})
    place_shikona = normalize_shikona(str(shikona_by_place.get(place, "")))
    if place_shikona:
        return place_shikona != alias

    place_key = parse_official_basho_key(place)
    debut_key = parse_official_basho_key(str(profile.get("debut", "")))
    return place_key is not None and debut_key is not None and place_key < debut_key


def build_rikishi_matchup_records(rikishi_list: list[dict], profiles: dict[int, dict]) -> list[dict]:
    active_ids = [int(rikishi["id"]) for rikishi in rikishi_list]
    if len(active_ids) != len(set(active_ids)):
        raise MatchupDataError("Duplicate active rikishi IDs")

    missing_ids = sorted(set(active_ids) - set(profiles))
    if missing_ids:
        raise MatchupDataError(f"Incomplete active profile set; missing IDs: {missing_ids}")

    aliases: dict[str, set[int]] = {}
    aliases_by_place: dict[tuple[str, str], set[int]] = {}
    for rikishi in rikishi_list:
        rikishi_id = int(rikishi["id"])
        profile = profiles.get(rikishi_id)
        if not isinstance(profile, dict):
            raise MatchupDataError(f"Invalid active profile: {rikishi_id}")
        shikona_history = profile.get("shikonaHistory")
        bout_history = profile.get("boutHistory")
        if not isinstance(shikona_history, list) or not shikona_history:
            raise MatchupDataError(f"Missing shikona history for active profile: {rikishi_id}")
        if not isinstance(bout_history, list) or not bout_history:
            raise MatchupDataError(f"Missing bout history for active profile: {rikishi_id}")
        current_name = normalize_shikona(str(rikishi.get("name", "")))
        parsed_names = [normalize_shikona(str(name)) for name in shikona_history]
        if current_name not in parsed_names:
            raise MatchupDataError(f"Unresolved current shikona for active profile: {rikishi_id}")
        names = [current_name, *parsed_names]
        for raw_name in names:
            name = normalize_shikona(str(raw_name))
            if name:
                aliases.setdefault(name, set()).add(rikishi_id)
        shikona_by_place = profile.get("shikonaByPlace", {})
        if not isinstance(shikona_by_place, dict):
            raise MatchupDataError(f"Invalid shikona-by-place history: {rikishi_id}")
        for raw_place, raw_name in shikona_by_place.items():
            place = str(raw_place).strip()
            name = normalize_shikona(str(raw_name))
            if place and name:
                aliases_by_place.setdefault((name, place), set()).add(rikishi_id)

    canonical_bouts: dict[tuple[int, int, str, int], int] = {}
    canonical_observers: dict[tuple[int, int, str, int], set[int]] = {}
    for profile_id in active_ids:
        raw_bouts = profiles[profile_id].get("boutHistory", [])
        if not isinstance(raw_bouts, list):
            raise MatchupDataError(f"Invalid bout history for active profile: {profile_id}")
        profile_bouts: dict[tuple[int, str, int], tuple[str, str]] = {}
        for raw_bout in raw_bouts:
            try:
                place = str(raw_bout["place"]).strip()
                day = int(raw_bout["day"])
                opponent_name = normalize_shikona(str(raw_bout["opponent"]))
                outcome = str(raw_bout["outcome"])
            except (KeyError, TypeError, ValueError) as exc:
                raise MatchupDataError(f"Invalid bout history entry for profile {profile_id}") from exc
            if not place or not 1 <= day <= 15 or not opponent_name or outcome not in {"win", "loss"}:
                raise MatchupDataError(f"Invalid bout history entry for profile {profile_id}")

            profile_identity = (profile_id, place, day)
            profile_value = (opponent_name, outcome)
            existing_profile_value = profile_bouts.get(profile_identity)
            if existing_profile_value is not None and existing_profile_value != profile_value:
                raise MatchupDataError(
                    f"Conflicting duplicate profile bout: {profile_id} {place} day {day}"
                )
            profile_bouts[profile_identity] = profile_value

        for (_, place, day), (opponent_name, outcome) in profile_bouts.items():
            alias_owners = aliases.get(opponent_name)
            place_alias_owners = aliases_by_place.get((opponent_name, place), set())
            if not alias_owners:
                if place_alias_owners:
                    raise MatchupDataError(
                        f"Unresolved active alias: {opponent_name} at {place}"
                    )
                continue
            place_owners = place_alias_owners & alias_owners
            if not place_owners:
                unresolved_owners = [
                    owner_id
                    for owner_id in alias_owners
                    if not active_alias_demonstrably_absent_at_place(
                        owner_id,
                        opponent_name,
                        place,
                        profiles,
                    )
                ]
                if unresolved_owners:
                    raise MatchupDataError(
                        f"Unresolved active alias: {opponent_name} at {place}"
                    )
                continue
            if len(place_owners) != 1:
                raise MatchupDataError(
                    f"Unresolved active alias: {opponent_name} at {place}"
                )
            opponent_id = next(iter(place_owners))
            if opponent_id == profile_id:
                continue
            rikishi1_id, rikishi2_id = sorted((profile_id, opponent_id))
            winner_id = profile_id if outcome == "win" else opponent_id
            bout_identity = (rikishi1_id, rikishi2_id, place, day)
            existing_winner = canonical_bouts.get(bout_identity)
            if existing_winner is not None and existing_winner != winner_id:
                raise MatchupDataError(
                    "Conflicting mirrored bout: "
                    f"{rikishi1_id}/{rikishi2_id} {place} day {day}"
                )
            canonical_bouts[bout_identity] = winner_id
            canonical_observers.setdefault(bout_identity, set()).add(profile_id)

    for bout_identity in canonical_bouts:
        rikishi1_id, rikishi2_id, place, day = bout_identity
        expected_observers = {rikishi1_id, rikishi2_id}
        if canonical_observers[bout_identity] != expected_observers:
            raise MatchupDataError(
                "Missing mirrored bout: "
                f"{rikishi1_id}/{rikishi2_id} {place} day {day}"
            )

    pair_wins: dict[tuple[int, int], list[int]] = {}
    for (rikishi1_id, rikishi2_id, _place, _day), winner_id in canonical_bouts.items():
        wins = pair_wins.setdefault((rikishi1_id, rikishi2_id), [0, 0])
        wins[0 if winner_id == rikishi1_id else 1] += 1

    records = [
        {
            "rikishi1Id": rikishi1_id,
            "rikishi2Id": rikishi2_id,
            "rikishi1Wins": wins[0],
            "rikishi2Wins": wins[1],
        }
        for (rikishi1_id, rikishi2_id), wins in sorted(pair_wins.items())
    ]
    validate_rikishi_matchup_records(records)
    return records


def validate_rikishi_matchup_records(records: list[dict]) -> None:
    pairs: set[tuple[int, int]] = set()
    for record in records:
        values = (
            record.get("rikishi1Id"),
            record.get("rikishi2Id"),
            record.get("rikishi1Wins"),
            record.get("rikishi2Wins"),
        )
        if any(type(value) is not int for value in values):
            raise MatchupDataError("Matchup fields must be integers")
        rikishi1_id, rikishi2_id, rikishi1_wins, rikishi2_wins = values
        if rikishi1_id >= rikishi2_id:
            raise MatchupDataError("Matchup rikishi IDs must be ordered ascending")
        if rikishi1_wins < 0 or rikishi2_wins < 0:
            raise MatchupDataError("Matchup wins must be non-negative")
        pair = (rikishi1_id, rikishi2_id)
        if pair in pairs:
            raise MatchupDataError(f"Duplicate matchup pair: {pair}")
        pairs.add(pair)


def generate_rikishi_matchup_endpoint(
    rikishi_list: list[dict],
    profiles: dict[int, dict],
    *,
    profile_limit: int,
    output_path: Path = RIKISHI_MATCHUPS_OUTPUT,
) -> bool:
    if profile_limit > 0:
        print("[info] Preserving rikishi-matchups.json after partial profile generation")
        return False

    records = build_rikishi_matchup_records(rikishi_list, profiles)
    document = {
        "updatedAt": current_timestamp_iso(),
        "matchups": records,
    }
    content = json.dumps(document, ensure_ascii=False, indent=2)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            "w",
            encoding="utf-8",
            newline="\n",
            dir=output_path.parent,
            prefix=f".{output_path.name}.",
            suffix=".tmp",
            delete=False,
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
            temp_path = Path(handle.name)
        os.replace(temp_path, output_path)
        temp_path = None
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)
    print(f"[info] Wrote {len(records)} matchups to {output_path}")
    return True


def build_rikishi_list(makuuchi: list[dict], juryo: list[dict]) -> list[dict]:
    """Build a flat list of all rikishi from rank groups"""
    rikishi_list = []
    for group in makuuchi + juryo:
        for side in ("east", "west"):
            for rikishi in group.get(side, []):
                rikishi_list.append({
                    "id": rikishi["id"],
                    "name": rikishi["name"],
                    "yomi": rikishi["yomi"],
                    "currentRank": rikishi["rank"],
                    "profileUrl": rikishi["profileUrl"],
                })
    return rikishi_list


def get_local_image_url(rikishi_id: int) -> str:
    """Check for local image and return the appropriate URL"""
    local_images_dir = Path("public/images/rikishi")

    # Check for different image formats in order of preference
    for ext in [".jpg", ".png", ".svg"]:
        image_path = local_images_dir / f"{rikishi_id}{ext}"
        if image_path.exists():
            return f"/images/rikishi/{rikishi_id}{ext}"

    return ""


def write_rikishi_json(rikishi_list: list[dict], profiles: dict[int, dict]) -> None:
    """Write rikishi.json with basic list and detailed profiles"""
    API_DIR.mkdir(parents=True, exist_ok=True)
    updated_at = current_timestamp_iso()

    # Write main rikishi.json with basic info
    rikishi_json = {
        "updatedAt": updated_at,
        "rikishi": rikishi_list,
    }
    write_text_lf(
        API_DIR / "rikishi.json",
        json.dumps(rikishi_json, ensure_ascii=False, indent=2),
    )

    # Write individual profile JSONs
    profile_dir = API_DIR / "rikishi"
    profile_dir.mkdir(exist_ok=True)
    local_image_count = 0
    written_profiles = 0
    active_ids = {int(rikishi["id"]) for rikishi in rikishi_list}
    for rikishi in rikishi_list:
        rikishi_id = rikishi["id"]
        profile_data = profiles.get(rikishi_id)
        if profile_data is None:
            # A failed fetch must never replace a known-good profile with empty defaults.
            print(f"[warn] preserving existing profile {rikishi_id}; fetch returned no data", file=sys.stderr)
            continue

        # Check for local image first, fall back to scraped photoUrl
        local_image_url = get_local_image_url(rikishi_id)
        photo_url = local_image_url if local_image_url else profile_data.get("photoUrl", "")
        if local_image_url:
            local_image_count += 1

        profile_json = {
            "id": rikishi_id,
            "name": rikishi["name"],
            "yomi": rikishi["yomi"],
            "currentRank": rikishi["currentRank"],
            "birthDate": profile_data.get("birthDate", ""),
            "height": profile_data.get("height", 0),
            "weight": profile_data.get("weight", 0),
            "shusshin": profile_data.get("shusshin", ""),
            "debut": profile_data.get("debut", ""),
            "careerStats": profile_data.get("careerStats", {"wins": 0, "losses": 0, "draws": 0}),
            "photoUrl": photo_url,
            "sourceUrl": rikishi["profileUrl"],
            "updatedAt": updated_at,
        }
        shikona_history = profile_data.get("shikonaHistory", [])
        if isinstance(shikona_history, list) and len(shikona_history) >= 2:
            profile_json["shikonaHistory"] = [str(name) for name in shikona_history]
        write_text_lf(
            profile_dir / f"{rikishi_id}.json",
            json.dumps(profile_json, ensure_ascii=False, indent=2),
        )
        written_profiles += 1

    stale_profiles = 0
    for profile_path in profile_dir.glob("*.json"):
        if profile_path.stem.isdigit() and int(profile_path.stem) not in active_ids:
            profile_path.unlink()
            stale_profiles += 1

    print(f"[info] Wrote {len(rikishi_list)} rikishi to rikishi.json and {written_profiles} profiles")
    if stale_profiles:
        print(f"[info] Removed {stale_profiles} stale profiles from public/api/v1/rikishi/")
    print(f"[info] Using {local_image_count} local images from public/images/rikishi/")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--torikumi-only", action="store_true", help="Only refresh torikumi outputs.")
    parser.add_argument("--rikishi-only", action="store_true", help="Only refresh rikishi profile data.")
    parser.add_argument(
        "--skip-rikishi-fetch",
        action="store_true",
        help="Skip fetching/writing rikishi profile JSON even when refreshing banzuke and torikumi.",
    )
    parser.add_argument(
        "--torikumi-scope",
        choices=TORIKUMI_SCOPES,
        default="all",
        help="Choose whether to refresh all torikumi data, result pages only, or schedule pages only.",
    )
    parser.add_argument(
        "--profile-limit",
        type=int,
        default=0,
        help="Limit number of rikishi profiles to fetch (0 = no limit).",
    )
    parser.add_argument(
        "--strict-torikumi-fetch",
        action="store_true",
        help="Fail when expected torikumi day fetches return no data.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    if args.rikishi_only:
        # Only fetch rikishi profiles without refreshing banzuke/torikumi
        makuuchi = None
        juryo = None
        makuuchi_meta = load_banzuke_meta(1)
        basho_name = str(makuuchi_meta.get("basho_name", ""))
        year_jp = str(makuuchi_meta.get("year_jp", ""))

        existing_banzuke_path = API_DIR / "banzuke.json"
        if existing_banzuke_path.exists():
            existing = json.loads(existing_banzuke_path.read_text(encoding="utf-8"))
            makuuchi = existing.get("makuuchi", [])
            juryo = existing.get("juryo", [])
        else:
            # Fall back to building rank groups
            makuuchi, _ = build_rank_groups(1)
            juryo, _ = build_rank_groups(2)
    elif args.torikumi_only:
        makuuchi = None
        juryo = None
        try:
            makuuchi_meta = load_banzuke_meta(1)
        except Exception as exc:
            existing_torikumi = load_existing_torikumi_json()
            if not existing_torikumi:
                raise
            print(
                f"[warn] banzuke metadata fetch failed in torikumi-only mode, using local fallback ({exc})",
                file=sys.stderr,
            )
            makuuchi_meta = build_torikumi_meta_fallback(existing_torikumi)
        basho_name = str(makuuchi_meta.get("basho_name", ""))
        year_jp = str(makuuchi_meta.get("year_jp", ""))
        if args.torikumi_scope in {"all", "result"}:
            makuuchi, juryo = load_existing_banzuke_rank_groups()
            if makuuchi is None or juryo is None:
                print("[warn] existing banzuke rank groups unavailable; skipping hoshitori refresh", file=sys.stderr)
    else:
        makuuchi, makuuchi_meta = build_rank_groups(1)
        juryo, _ = build_rank_groups(2)
        basho_name = str(makuuchi_meta.get("basho_name", ""))
        year_jp = str(makuuchi_meta.get("year_jp", ""))

    # Handle rikishi profile fetching
    profiles: dict[int, dict] = {}
    active_rikishi_list: list[dict] = []
    rikishi_list: list[dict] = []
    if makuuchi is not None and juryo is not None and not args.skip_rikishi_fetch:
        active_rikishi_list = build_rikishi_list(makuuchi, juryo)
        rikishi_list = active_rikishi_list

        limit = args.profile_limit
        if limit > 0:
            rikishi_list = rikishi_list[:limit]

        print(f"[info] Fetching profiles for {len(rikishi_list)} rikishi...")
        for i, rikishi in enumerate(rikishi_list):
            if (i + 1) % 10 == 0:
                print(f"[info] Progress: {i + 1}/{len(rikishi_list)}")
            profile = load_rikishi_profile(rikishi["id"])
            if profile:
                profiles[rikishi["id"]] = profile
            time.sleep(0.3)  # Be polite to the server

    elif makuuchi is not None and juryo is not None and args.skip_rikishi_fetch:
        print("[info] Skipping rikishi profile refresh (--skip-rikishi-fetch)")

    # Handle torikumi/banzuke if needed
    if not args.rikishi_only:
        basho_info = makuuchi_meta["BashoInfo"]
        basho_id = int(basho_info.get("basho_id", 1))
        updated_at = str(basho_info.get("today", ""))
        existing_torikumi = load_existing_torikumi_json()
        official_start_date = load_official_basho_start_date(year_jp, basho_name)
        if official_start_date is None and existing_torikumi and (
            str(existing_torikumi.get("bashoName", "")) == basho_name
            and str(existing_torikumi.get("year", "")) == year_jp
        ):
            official_start_date = infer_start_date_from_existing_torikumi(existing_torikumi)
        if official_start_date is not None:
            current_day = determine_current_basho_day(official_start_date)
        else:
            current_day = safe_int(basho_info.get("day", 1), 1)

        generation_existing = existing_torikumi
        if generation_existing and (
            str(generation_existing.get("bashoName", "")) != basho_name
            or str(generation_existing.get("year", "")) != year_jp
        ):
            generation_existing = None
        fetch_days = resolve_torikumi_fetch_days(
            torikumi_only=args.torikumi_only,
            scope=args.torikumi_scope,
            current_day=current_day,
            existing_torikumi=existing_torikumi,
        )

        torikumi_dataset = build_torikumi_dataset(
            basho_id,
            current_day,
            updated_at,
            generation_existing,
            fetch_days=fetch_days,
            official_start_date=official_start_date,
            strict_fetch=args.strict_torikumi_fetch,
            require_complete_schedule=requires_complete_schedule(args.torikumi_scope),
        )
        torikumi_dataset["bashoId"] = basho_id
        torikumi_dataset = apply_torikumi_scope(
            torikumi_dataset,
            args.torikumi_scope,
            existing_torikumi,
        )
        if makuuchi is not None and juryo is not None:
            apply_result_days_to_rank_groups(makuuchi, torikumi_dataset.get("resultDays", []))
            apply_result_days_to_rank_groups(juryo, torikumi_dataset.get("resultDays", []))
        torikumi_dataset, torikumi_changed = preserve_torikumi_timestamps_if_unchanged(
            torikumi_dataset,
            existing_torikumi,
            year_jp=year_jp,
            basho_name=basho_name,
        )
        if not torikumi_changed:
            print("[info] Torikumi payload unchanged; preserving existing timestamps")

        if makuuchi is not None and juryo is not None and not args.skip_rikishi_fetch:
            generate_rikishi_matchup_endpoint(
                active_rikishi_list,
                profiles,
                profile_limit=args.profile_limit,
            )
            write_rikishi_json(active_rikishi_list, profiles)

        if makuuchi is not None and juryo is not None:
            write_sumo_data(makuuchi, juryo)
        if torikumi_changed:
            write_torikumi_data(torikumi_dataset, year_jp, basho_name)
            write_api_json(torikumi_dataset, year_jp, basho_name, makuuchi, juryo)
        else:
            # No-op: skip torikumi JSON/TS writes so the on-disk files stay
            # byte-identical to before. banzuke.json may still need to be
            # written when makuuchi/juryo are refreshed (full mode).
            write_api_json(
                torikumi_dataset,
                year_jp,
                basho_name,
                makuuchi,
                juryo,
                write_torikumi_json=False,
            )

        print(
            "updated: "
            f"mode={'rikishi-only' if args.rikishi_only else 'torikumi-only' if args.torikumi_only else 'full'}, "
            f"scope={args.torikumi_scope}, "
            f"result_days={len(torikumi_dataset['resultDays'])}, "
            f"schedule_days={len(torikumi_dataset['scheduleDays'])}"
        )
    else:
        if makuuchi is not None and juryo is not None and not args.skip_rikishi_fetch:
            generate_rikishi_matchup_endpoint(
                active_rikishi_list,
                profiles,
                profile_limit=args.profile_limit,
            )
            write_rikishi_json(active_rikishi_list, profiles)
        print(
            f"updated: rikishi_only, "
            f"profiles_collected={len(profiles)}"
        )


if __name__ == "__main__":
    main()
