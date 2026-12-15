import importlib.util
from datetime import datetime, timedelta, timezone
import json
import pathlib
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("validate_torikumi", pathlib.Path(__file__).with_name("validate_torikumi.py"))
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(MODULE)

FRESH_TIMESTAMP = datetime.now(timezone.utc).isoformat()
STALE_TIMESTAMP = (datetime.now(timezone.utc) - timedelta(days=MODULE.DEFAULT_MAX_AGE_DAYS + 5)).isoformat()
OLD_TIMESTAMP = (datetime.now(timezone.utc) - timedelta(days=MODULE.DEFAULT_WARN_AGE_DAYS + 5)).isoformat()


def match(east=1, west=2, *, kimarite="", winner=None, is_playoff=False, bout_no=None):
    value = {
        "eastProfileUrl": f"https://www.sumo.or.jp/ResultRikishiData/profile/{east}/",
        "westProfileUrl": f"https://www.sumo.or.jp/ResultRikishiData/profile/{west}/",
        "kimarite": kimarite,
        "winner": winner,
        "boutNo": bout_no if bout_no is not None else east,
    }
    if is_playoff:
        value["isPlayoff"] = True
    return value


def payload(makuuchi=None, juryo=None, *, absentees=None, updated_at=None):
    pending = {"status": "pending", "data": {"makuuchi": {"matches": []}, "juryo": {"matches": []}}}
    days = [pending for _ in range(14)]
    days.insert(0, {"day": 1, "status": "published", "data": {
        "makuuchi": {"matches": makuuchi if makuuchi is not None else [match(1, 2, bout_no=1)], "absentees": absentees or []},
        "juryo": {"matches": juryo if juryo is not None else [match(3, 4, bout_no=1)], "absentees": []},
    }})
    timestamp = updated_at if updated_at is not None else FRESH_TIMESTAMP
    return {"bashoId": 637, "updatedAt": timestamp, "resultUpdatedAt": timestamp, "scheduleUpdatedAt": timestamp,
            "resultDays": [pending for _ in range(15)], "scheduleDays": days}


def set_published_day(value, day):
    value["scheduleDays"][0]["day"] = day
    return value


class ValidateTorikumiTest(unittest.TestCase):
    def run_payload(self, value):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "torikumi.json"
            path.write_text(json.dumps(value), encoding="utf-8")
            return MODULE.main(str(path))

    def test_accepts_complete_published_schedule_and_cross_division_participant(self):
        self.assertEqual(self.run_payload(payload(makuuchi=[match(10, 30)], juryo=[match(31, 32)])), 0)

    def test_accepts_each_partial_published_schedule(self):
        self.assertEqual(self.run_payload(payload(makuuchi=[])), 0)
        self.assertEqual(self.run_payload(payload(juryo=[])), 0)

    def test_rejects_absentee_inference_for_partial_schedule(self):
        self.assertEqual(self.run_payload(payload(juryo=[], absentees=[{"id": 99}])), 1)
        self.assertEqual(self.run_payload(payload(makuuchi=[], absentees=[{"id": 99}])), 1)

    def test_rejects_empty_day_invalid_ids_duplicate_bouts_and_participants(self):
        invalid_cases = [
            payload(makuuchi=[], juryo=[]),
            payload(makuuchi=[match(0, 2)]),
            payload(makuuchi=[match(1, 2)], juryo=[match(2, 1)]),
            payload(makuuchi=[match(1, 2), match(1, 5)]),
        ]
        for value in invalid_cases:
            with self.subTest(value=value):
                self.assertEqual(self.run_payload(value), 1)

    def test_absentee_overlap_only_allows_precise_fusen_loser(self):
        absentee = [{"id": 2}]
        self.assertEqual(self.run_payload(payload(makuuchi=[match(1, 2)], absentees=absentee)), 1)
        self.assertEqual(self.run_payload(payload(makuuchi=[match(1, 2, kimarite="不戦", winner="east")], absentees=absentee)), 0)
        self.assertEqual(self.run_payload(payload(makuuchi=[match(1, 2, kimarite="不戦", winner="west")], absentees=absentee)), 1)
        self.assertEqual(self.run_payload(payload(makuuchi=[match(1, 2, kimarite="不戦", winner="east"), match(2, 5)], absentees=absentee)), 1)

    def test_malformed_structure_returns_one(self):
        value = payload()
        value["scheduleDays"][0]["data"]["makuuchi"]["matches"] = "bad"
        self.assertEqual(self.run_payload(value), 1)
        self.assertEqual(self.run_payload([]), 1)

    def test_allows_senshuraku_playoff_repeat_but_not_duplicate_pair(self):
        playoff = set_published_day(payload(makuuchi=[match(1, 2), match(1, 5, is_playoff=True)]), 15)
        playoff["scheduleDays"][0]["data"]["makuuchi"]["matches"][1]["boutNo"] = 2
        ordinary = set_published_day(payload(makuuchi=[match(1, 2), match(1, 5)]), 15)
        ordinary["scheduleDays"][0]["data"]["makuuchi"]["matches"][1]["boutNo"] = 2
        duplicate = set_published_day(payload(makuuchi=[match(1, 2), match(2, 1)]), 15)
        duplicate["scheduleDays"][0]["data"]["makuuchi"]["matches"][1]["boutNo"] = 2
        self.assertEqual(self.run_payload(playoff), 0)
        self.assertEqual(self.run_payload(ordinary), 1)
        self.assertEqual(self.run_payload(duplicate), 1)

    def test_allows_reversed_same_pair_playoff_and_multiple_distinct_playoffs(self):
        value = set_published_day(payload(makuuchi=[
            match(1, 2), match(2, 1, is_playoff=True), match(1, 2, is_playoff=True)]), 15)
        value["scheduleDays"][0]["data"]["makuuchi"]["matches"][1]["boutNo"] = 22
        value["scheduleDays"][0]["data"]["makuuchi"]["matches"][2]["boutNo"] = 23
        self.assertEqual(self.run_payload(value), 0)

    def test_rejects_duplicate_bout_number_and_cross_division_playoff_reappearance(self):
        duplicate_no = set_published_day(payload(makuuchi=[match(1, 2), match(5, 6, is_playoff=True)]), 15)
        duplicate_no["scheduleDays"][0]["data"]["makuuchi"]["matches"][1]["boutNo"] = 1
        cross = set_published_day(payload(makuuchi=[match(1, 2)], juryo=[match(2, 3, is_playoff=True)]), 15)
        self.assertEqual(self.run_payload(duplicate_no), 1)
        self.assertEqual(self.run_payload(cross), 1)

    def test_allows_same_bout_number_across_different_divisions(self):
        value = payload(
            makuuchi=[match(1, 2, bout_no=1), match(5, 6, bout_no=2)],
            juryo=[match(3, 4, bout_no=1), match(7, 8, bout_no=2)],
        )
        self.assertEqual(self.run_payload(value), 0)

    def test_rejects_invalid_iso_timestamp(self):
        self.assertEqual(self.run_payload(payload(updated_at="not-a-date")), 1)

    def test_rejects_stale_updated_at(self):
        self.assertEqual(self.run_payload(payload(updated_at=STALE_TIMESTAMP)), 1)

    def test_allows_warning_age_within_max(self):
        # Warning band (older than warn, newer than max) should still pass.
        self.assertEqual(self.run_payload(payload(updated_at=OLD_TIMESTAMP)), 0)

    def test_skip_freshness_allows_stale_noop_but_still_rejects_invalid_timestamp(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "torikumi.json"
            path.write_text(json.dumps(payload(updated_at=STALE_TIMESTAMP)), encoding="utf-8")
            self.assertEqual(MODULE.main(str(path), skip_freshness=True), 0)
            path.write_text(json.dumps(payload(updated_at="not-a-date")), encoding="utf-8")
            self.assertEqual(MODULE.main(str(path), skip_freshness=True), 1)

    def test_env_overrides_lower_max_age_threshold(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "torikumi.json"
            path.write_text(json.dumps(payload(updated_at=OLD_TIMESTAMP)), encoding="utf-8")
            self.assertEqual(MODULE.main(str(path)), 0)
            import os
            os.environ["TORIKUMI_MAX_AGE_DAYS"] = "10"
            try:
                self.assertEqual(MODULE.main(str(path)), 1)
            finally:
                os.environ.pop("TORIKUMI_MAX_AGE_DAYS", None)


if __name__ == "__main__":
    unittest.main()
