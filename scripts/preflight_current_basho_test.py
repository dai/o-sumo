import importlib.util
import json
import pathlib
import sys
import tempfile
import unittest
from datetime import date
from contextlib import redirect_stdout
from io import StringIO
from unittest import mock


SCRIPT = pathlib.Path(__file__).with_name("preflight_current_basho.py")
SPEC = importlib.util.spec_from_file_location("preflight_current_basho", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
sys.modules[SPEC.name] = MODULE
SPEC.loader.exec_module(MODULE)

FIXTURES = pathlib.Path(__file__).parent / "fixtures" / "preflight"


def current_payload(*, month: str = "202607", duplicate_day: bool = False) -> tuple[dict, dict]:
    banzuke = {
        "bashoName": "七月場所",
        "year": "令和八年",
        "updatedAt": "2026-07-26T18:44:23+09:00",
        "makuuchi": [{"title": "幕内", "east": [{"id": i} for i in range(42)], "west": []}],
        "juryo": [{"title": "十両", "east": [{"id": 1000 + i} for i in range(28)], "west": []}],
    }
    def days(mode: str) -> list[dict]:
        result = []
        for day in range(1, 16):
            day_date = date(2026, 7, 11 + day).strftime("%Y%m%d")
            result.append({
                "day": day,
                "pathDate": day_date,
                "isoDate": date(2026, 7, 11 + day).isoformat(),
                "status": "published" if mode == "result" or day == 15 else "pending",
                "data": {"makuuchi": {"matches": []}, "juryo": {"matches": []}},
            })
        if duplicate_day:
            result.append(dict(result[-1]))
        return result
    torikumi = {
        "bashoName": "七月場所",
        "year": "令和八年",
        "resultDays": days("result"),
        "scheduleDays": days("schedule"),
    }
    if month != "202607":
        banzuke["bashoName"] = "九月場所"
        torikumi["bashoName"] = "九月場所"
        for entries in (torikumi["resultDays"], torikumi["scheduleDays"]):
            for entry in entries:
                entry["pathDate"] = "202609" + f"{entry['day']:02d}"
                entry["isoDate"] = date(2026, 9, entry["day"]).isoformat()
    return banzuke, torikumi


def official_schedule() -> MODULE.OfficialSchedule:
    html = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
    return MODULE.parse_official_schedule(html, "202609")


def default_path_dates(month: str) -> list[str]:
    if month == "202607":
        return [date(2026, 7, 11 + day).strftime("%Y%m%d") for day in range(1, 16)]
    return [f"{month}{day:02d}" for day in range(1, 16)]


def index_entry(month: str, *, path_dates: list[str] | None = None) -> dict:
    dates = path_dates or default_path_dates(month)

    def days() -> list[dict]:
        return [
            {
                "day": day,
                "isoDate": date(int(dates[day - 1][:4]), int(dates[day - 1][4:6]), int(dates[day - 1][6:])).isoformat(),
                "pathDate": dates[day - 1],
                "label": f"{day}日目",
                "dayHead": f"{day}日目",
                "status": "published",
                "statusMessage": None,
            }
            for day in range(1, 16)
        ]

    return {
        "monthKey": month,
        "year": "令和八年",
        "bashoName": "七月場所",
        "updatedAt": "2026-07-26T18:44:23+09:00",
        "resultUpdatedAt": "2026-07-26T18:44:23+09:00",
        "scheduleUpdatedAt": "2026-07-26T18:44:23+09:00",
        "resultDays": days(),
        "scheduleDays": days(),
    }


def write_authoritative_sources(
    root: pathlib.Path,
    *,
    months: tuple[str, ...] = ("202607", "202605"),
    current: str = "202607",
    route_text: str = "",
    sitemap_source: bool = True,
    index_entries: list[dict] | None = None,
    redirects: str = "",
    snapshot_files: bool = True,
    snapshot_basho_name: str = "七月場所",
) -> None:
    (root / "app/lib").mkdir(parents=True, exist_ok=True)
    (root / "public/api/v1").mkdir(parents=True, exist_ok=True)
    (root / ".github/workflows").mkdir(parents=True, exist_ok=True)

    identifiers = {
        month: {
            "torikumi": f"MONTH{month}_TORIKUMI_DATA",
            "banzuke": f"MONTH{month}_BANZUKE_DATA",
            "constants": [
                f"MONTH{month}_BASHO_NAME",
                f"MONTH{month}_YEAR",
                f"MONTH{month}_UPDATED_AT",
                f"MONTH{month}_MAKUUCHI_DATA",
                f"MONTH{month}_JURYO_DATA",
            ],
        }
        for month in months
    }
    (root / "app/lib/archive-months.ts").write_text(
        "export const PAST_ARCHIVE_MONTH_KEYS = ["
        + ", ".join(f"'{month}'" for month in months)
        + "] as const;\n",
        encoding="utf-8",
    )

    imports = "".join(
        f"import {{ {identifiers[month]['torikumi']} }} from './month{month}-data';\n"
        f"import {{\n  " + ",\n  ".join(identifiers[month]["constants"]) + f",\n}} from './month{month}-banzuke-data';\n"
        for month in months
    )

    consts = "".join(
        f"const {identifiers[month]['banzuke']}: ArchiveBanzukeData = {{\n"
        f"  bashoName: {identifiers[month]['constants'][0]},\n"
        f"  year: {identifiers[month]['constants'][1]},\n"
        f"  updatedAt: {identifiers[month]['constants'][2]},\n"
        f"  makuuchi: {identifiers[month]['constants'][3]},\n"
        f"  juryo: {identifiers[month]['constants'][4]},\n"
        f"}};\n\n"
        for month in months
    )

    def branches(key: str) -> str:
        return "".join(
            f"  if (monthKey === '{month}') {{\n    return {identifiers[month][key]};\n  }}\n"
            for month in months
        )

    (root / "app/lib/archive-basho-data.ts").write_text(
        imports
        + "\n"
        + consts
        + "export function getTorikumiArchiveByMonthKey(monthKey: string) {\n"
        + branches("torikumi")
        + "  throw new Error('unknown');\n}\n"
        + "\nexport function getBanzukeDataByMonthKey(monthKey: string) {\n"
        + branches("banzuke")
        + "  throw new Error('unknown');\n}\n",
        encoding="utf-8",
    )

    if snapshot_files:
        for month in months:
            constants = identifiers[month]["constants"]
            (root / f"app/lib/month{month}-data.ts").write_text(
                f"export const {identifiers[month]['torikumi']} = "
                f"{{ \"bashoName\": \"{snapshot_basho_name}\", \"year\": \"令和八年\" }};\n",
                encoding="utf-8",
            )
            (root / f"app/lib/month{month}-banzuke-data.ts").write_text(
                f"export const {constants[0]} = '{snapshot_basho_name}';\n"
                f"export const {constants[1]} = '令和八年';\n"
                f"export const {constants[2]} = '2026-07-26T18:44:23+09:00';\n"
                f"export const {constants[3]}: RankGroup[] = [];\n"
                f"export const {constants[4]}: RankGroup[] = [];\n",
                encoding="utf-8",
            )

    entries = index_entries if index_entries is not None else [index_entry(month) for month in months]
    (root / "app/lib/archive-route-index.generated.ts").write_text(
        "export const ARCHIVE_ROUTE_INDEX: ArchiveRouteIndexEntry[] = "
        + json.dumps(entries, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )
    (root / "app/lib/archives-data.ts").write_text(
        "import { ARCHIVE_ROUTE_INDEX } from './archive-route-index.generated';\n",
        encoding="utf-8",
    )
    (root / "app/lib/torikumi-routes.ts").write_text(route_text, encoding="utf-8")
    (root / "public/_redirects").write_text(redirects, encoding="utf-8")
    if sitemap_source:
        (root / "app/lib/sitemap.ts").write_text(
            "export function getSitemapEntries() { return days.filter((day) => day.status === 'published'); }\n",
            encoding="utf-8",
        )

    banzuke, torikumi = current_payload(month=current)
    (root / "public/api/v1/banzuke.json").write_text(json.dumps(banzuke, ensure_ascii=False), encoding="utf-8")
    (root / "public/api/v1/torikumi.json").write_text(json.dumps(torikumi, ensure_ascii=False), encoding="utf-8")
    for workflow in MODULE.WORKFLOW_FILES:
        (root / workflow).write_text("on:\n  workflow_dispatch:\n", encoding="utf-8")


class PreflightParsingTests(unittest.TestCase):
    def test_official_schedule_fixture_has_target_month_and_15_consecutive_days(self):
        html = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
        schedule = MODULE.parse_official_schedule(html, "202609")

        self.assertEqual(schedule.month_key, "202609")
        self.assertEqual(schedule.start_date, date(2026, 9, 13))
        self.assertEqual(schedule.end_date, date(2026, 9, 27))
        self.assertEqual(schedule.days, tuple(date(2026, 9, day) for day in range(13, 28)))
        self.assertEqual(schedule.ticket_sale_date, date(2026, 8, 8))
        self.assertEqual(schedule.banzuke_date, date(2026, 8, 31))

    def test_official_banzuke_fixture_has_expected_division_counts(self):
        payload = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        banzuke = MODULE.parse_official_banzuke(payload, "202609")

        self.assertEqual(banzuke.month_key, "202609")
        self.assertEqual(banzuke.makuuchi_count, 42)
        self.assertEqual(banzuke.juryo_count, 28)

    def test_unpublished_official_fixture_is_rejected_without_local_fallback(self):
        with self.assertRaises(ValueError):
            MODULE.parse_official_schedule("<html><body>七月場所 令和8年7月12日</body></html>", "202609")
        payload = {"Result": "1", "month_key": "202607", "makuuchi_count": 42, "juryo_count": 28}
        with self.assertRaises(ValueError):
            MODULE.parse_official_banzuke(payload, "202609")

    def test_schedule_requires_structural_four_date_fields_and_exact_interval(self):
        malformed = "<tr><td>九月場所</td><td>令和8年8/8(土)</td><td>令和8年8/31(月)</td><td>令和8年9/13(日)</td><td>令和8年9/26(土)</td></tr>"
        with self.assertRaises(ValueError):
            MODULE.parse_official_schedule(malformed, "202609")

    def test_banzuke_identity_must_match_target_dates_in_both_divisions(self):
        payload = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        payload["juryo"]["BashoInfo"]["start_date"] = "2026-07-12"
        with self.assertRaises(ValueError):
            MODULE.parse_official_banzuke(payload, "202609", schedule=MODULE.parse_official_schedule((FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8"), "202609"))

    def test_official_banzuke_requires_both_explicit_published_complete_divisions(self):
        fixture = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        required_fields = ("basho_id", "basho_name", "year_jp", "start_date", "end_date")
        for division in ("makuuchi", "juryo"):
            missing_division = json.loads(json.dumps(fixture))
            del missing_division[division]
            with self.subTest(case=f"missing {division}"):
                with self.assertRaises(ValueError):
                    MODULE.parse_official_banzuke(missing_division, "202609")
            missing_result = json.loads(json.dumps(fixture))
            del missing_result[division]["Result"]
            with self.subTest(case=f"missing {division} Result"):
                with self.assertRaises(ValueError):
                    MODULE.parse_official_banzuke(missing_result, "202609")
            missing_info = json.loads(json.dumps(fixture))
            del missing_info[division]["BashoInfo"]
            with self.subTest(case=f"missing {division} BashoInfo"):
                with self.assertRaises(ValueError):
                    MODULE.parse_official_banzuke(missing_info, "202609")
            for field in required_fields:
                missing_field = json.loads(json.dumps(fixture))
                del missing_field[division]["BashoInfo"][field]
                with self.subTest(case=f"missing {division} {field}"):
                    with self.assertRaises(ValueError):
                        MODULE.parse_official_banzuke(missing_field, "202609")

    def test_run_preflight_blocks_official_fetch_failure_and_wrong_count(self):
        schedule = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
        banzuke = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        with mock.patch.object(MODULE, "fetch_official_banzuke", side_effect=RuntimeError("official endpoint unavailable")):
            failed_fetch = MODULE.run_preflight(root=pathlib.Path("."), schedule_html=schedule)
        self.assertEqual((failed_fetch.status, failed_fetch.exit_code), ("BLOCKED", 1))

        banzuke["makuuchi"]["makuuchi_count"] = 41
        wrong_count = MODULE.run_preflight(root=pathlib.Path("."), schedule_html=schedule, banzuke_payload=banzuke)
        self.assertEqual((wrong_count.status, wrong_count.exit_code), ("BLOCKED", 1))

    def test_wrong_official_identity_reports_ascii_stable_month_evidence(self):
        schedule = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
        banzuke = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        for division in ("makuuchi", "juryo"):
            banzuke[division]["BashoInfo"].update({
                "basho_name": "七月場所",
                "start_date": "2026-07-12",
                "end_date": "2026-07-26",
            })
        result = MODULE.run_preflight(root=pathlib.Path("."), schedule_html=schedule, banzuke_payload=banzuke)
        gate = next(gate for gate in result.gates if gate.name == "official banzuke fetched and parsed")
        self.assertIn("expected=202609 actual=202607", gate.actual)
        self.assertEqual((result.status, result.exit_code), ("BLOCKED", 1))

    def test_official_schedule_picks_target_year_among_duplicate_basho_rows(self):
        # The official annual schedule lists the same basho name across multiple
        # years (e.g. 九月場所 for 令和8/9/10年). The parser must select the row
        # whose first day matches the requested target month, not the first
        # matching row in document order.
        html = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")

        schedule_202609 = MODULE.parse_official_schedule(html, "202609")
        self.assertEqual(schedule_202609.start_date, date(2026, 9, 13))
        self.assertEqual(schedule_202609.end_date, date(2026, 9, 27))

        schedule_202709 = MODULE.parse_official_schedule(html, "202709")
        self.assertEqual(schedule_202709.start_date, date(2027, 9, 12))
        self.assertEqual(schedule_202709.end_date, date(2027, 9, 26))

        schedule_202809 = MODULE.parse_official_schedule(html, "202809")
        self.assertEqual(schedule_202809.start_date, date(2028, 9, 10))
        self.assertEqual(schedule_202809.end_date, date(2028, 9, 24))

        # Years not present in the fixture must be rejected so the parser
        # never silently falls back to a different year's row.
        with self.assertRaises(ValueError):
            MODULE.parse_official_schedule(html, "202509")
        with self.assertRaises(ValueError):
            MODULE.parse_official_schedule(html, "202909")

    def test_official_schedule_handles_br_separated_year_and_date_format(self):
        # Real schedule page renders dates as `令和8年<br>8/8(土)` with `<br>`
        # between the year and the slash-formatted date. The fixture mirrors
        # that format so the parser is exercised against the actual site
        # markup rather than a simplified stand-in.
        html = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
        schedule = MODULE.parse_official_schedule(html, "202609")
        self.assertEqual(schedule.ticket_sale_date, date(2026, 8, 8))
        self.assertEqual(schedule.banzuke_date, date(2026, 8, 31))


class PreflightGateTests(unittest.TestCase):
    def build(self, **kwargs) -> pathlib.Path:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = pathlib.Path(directory.name)
        write_authoritative_sources(root, **kwargs)
        return root

    def evaluate(self, root: pathlib.Path):
        return MODULE.evaluate_source_contracts(root, "202607", "202609", official_schedule())

    def gate(self, gates, name: str):
        return next(gate for gate in gates if gate.name == name)

    def test_current_payload_contract_passes_and_duplicate_day_fails(self):
        banzuke, torikumi = current_payload()
        gates = MODULE.evaluate_local_contracts(banzuke, torikumi, "202607")
        self.assertTrue(all(gate.ok for gate in gates), gates)

        _, duplicate_torikumi = current_payload(duplicate_day=True)
        duplicate_gates = MODULE.evaluate_local_contracts(banzuke, duplicate_torikumi, "202607")
        self.assertTrue(any(not gate.ok for gate in duplicate_gates))

    def test_day_contract_rejects_duplicate_gap_and_out_of_order_dates(self):
        banzuke, torikumi = current_payload()
        for case in ("duplicate", "gap", "out_of_order"):
            mutated = json.loads(json.dumps(torikumi))
            entries = mutated["resultDays"]
            if case == "duplicate":
                entries[1]["pathDate"] = entries[0]["pathDate"]
                entries[1]["isoDate"] = entries[0]["isoDate"]
            elif case == "gap":
                entries[1]["pathDate"] = "20260715"
                entries[1]["isoDate"] = "2026-07-15"
            else:
                entries[0]["pathDate"], entries[1]["pathDate"] = entries[1]["pathDate"], entries[0]["pathDate"]
                entries[0]["isoDate"], entries[1]["isoDate"] = entries[1]["isoDate"], entries[0]["isoDate"]
            with self.subTest(case=case):
                gates = MODULE.evaluate_local_contracts(banzuke, mutated, "202607")
                self.assertFalse(self.gate(gates, "local result day contract").ok)

    def test_outgoing_archive_passes_for_registered_current_month(self):
        # The default fixture is the in-between state: 202607 is still the
        # current data and is already registered as a past archive.
        gates = self.evaluate(self.build())
        self.assertTrue(all(gate.ok for gate in gates), gates)

    def test_outgoing_archive_requires_current_month_in_month_list(self):
        gates = self.evaluate(self.build(months=("202605",)))
        archive_gate = self.gate(gates, "outgoing archive uniqueness")
        self.assertFalse(archive_gate.ok)
        self.assertIn("current month not registered", archive_gate.actual)

    def test_outgoing_archive_rejects_duplicate_month(self):
        gates = self.evaluate(self.build(months=("202607", "202607")))
        self.assertFalse(self.gate(gates, "outgoing archive uniqueness").ok)

    def test_outgoing_archive_requires_regenerated_index(self):
        gates = self.evaluate(self.build(index_entries=[index_entry("202605")]))
        self.assertFalse(self.gate(gates, "outgoing archive uniqueness").ok)

    def test_outgoing_archive_requires_snapshot_branches_and_files(self):
        missing_files = self.evaluate(self.build(snapshot_files=False))
        self.assertFalse(self.gate(missing_files, "outgoing archive uniqueness").ok)

        root = self.build()
        path = root / "app/lib/archive-basho-data.ts"
        path.write_text(
            path.read_text(encoding="utf-8").replace("monthKey === '202607'", "monthKey === '202699'"),
            encoding="utf-8",
        )
        missing_branch = self.evaluate(root)
        self.assertFalse(self.gate(missing_branch, "outgoing archive uniqueness").ok)

    def test_outgoing_archive_rejects_snapshot_of_another_basho(self):
        gates = self.evaluate(self.build(snapshot_basho_name="九月場所"))
        self.assertFalse(self.gate(gates, "outgoing archive uniqueness").ok)

    def test_outgoing_archive_rejects_live_data_module_instead_of_snapshot(self):
        # Pointing the archive branch at the live data module passes an identity
        # check today and silently serves the next basho after the switch.
        root = self.build()
        path = root / "app/lib/archive-basho-data.ts"
        text = path.read_text(encoding="utf-8")
        text = text.replace(
            "import { MONTH202607_TORIKUMI_DATA } from './month202607-data';",
            "import { MONTH202607_TORIKUMI_DATA } from './month202607-data';\n"
            "import { torikumiArchive } from './torikumi-data';",
        )
        text = text.replace("    return MONTH202607_TORIKUMI_DATA;", "    return torikumiArchive;")
        path.write_text(text, encoding="utf-8")
        (root / "app/lib/torikumi-data.ts").write_text(
            'export const torikumiArchive = { "bashoName": "七月場所", "year": "令和八年" };\n',
            encoding="utf-8",
        )

        gates = self.evaluate(root)
        archive_gate = self.gate(gates, "outgoing archive uniqueness")
        self.assertFalse(archive_gate.ok)
        self.assertIn("live data module", archive_gate.actual)

    def test_target_paths_use_official_schedule_days(self):
        paths = MODULE._target_paths(official_schedule())
        self.assertIn("/20260913-torikumi/", paths)
        self.assertIn("/20260927-yotei/", paths)
        self.assertNotIn("/20260901-torikumi/", paths)

    def test_target_reference_in_redirects_fails_route_and_absence_gates(self):
        gates = self.evaluate(self.build(redirects="/202609-banzuke /202609-banzuke/ 200\n"))
        self.assertFalse(self.gate(gates, "simulated target route uniqueness").ok)
        self.assertFalse(self.gate(gates, "target absent from current route/sitemap/redirect sources").ok)
        self.assertTrue(self.gate(gates, "simulated target sitemap uniqueness").ok)

    def test_target_reference_in_archive_months_fails_absence_gate(self):
        root = self.build()
        path = root / "app/lib/archive-months.ts"
        path.write_text(
            path.read_text(encoding="utf-8").replace("'202605'", "'202605', '202609'"),
            encoding="utf-8",
        )
        gates = self.evaluate(root)
        self.assertFalse(self.gate(gates, "target absent from current route/sitemap/redirect sources").ok)

    def test_target_day_collision_in_index_fails_route_and_sitemap_gates(self):
        dates = default_path_dates("202605")
        dates[0] = "20260913"
        gates = self.evaluate(self.build(index_entries=[index_entry("202607"), index_entry("202605", path_dates=dates)]))
        self.assertFalse(self.gate(gates, "simulated target route uniqueness").ok)
        self.assertFalse(self.gate(gates, "simulated target sitemap uniqueness").ok)

    def test_duplicate_index_path_dates_fail_sitemap_gate(self):
        dates = default_path_dates("202605")
        dates[0] = "20260712"
        gates = self.evaluate(self.build(index_entries=[index_entry("202607"), index_entry("202605", path_dates=dates)]))
        self.assertFalse(self.gate(gates, "simulated target sitemap uniqueness").ok)
        self.assertTrue(self.gate(gates, "simulated target route uniqueness").ok)

    def test_missing_authoritative_sitemap_source_fails_closed(self):
        gates = self.evaluate(self.build(sitemap_source=False))
        self.assertFalse(self.gate(gates, "simulated target sitemap uniqueness").ok)

    def test_target_routes_are_unique_and_absent_from_current_sources(self):
        root = self.build(
            route_text="export const JULY2026_RESULT_PATH = '/202607-torikumi';\n",
            redirects="/202605-banzuke /202605-banzuke/ 200\n",
        )
        gates = self.evaluate(root)
        self.assertTrue(all(gate.ok for gate in gates), gates)

        (root / "app/lib/torikumi-routes.ts").write_text("const paths = ['/202609-banzuke/'];\n", encoding="utf-8")
        blocked = self.evaluate(root)
        self.assertFalse(self.gate(blocked, "simulated target route uniqueness").ok)
        self.assertFalse(self.gate(blocked, "target absent from current route/sitemap/redirect sources").ok)

    def test_workflow_dispatch_is_required_and_schedule_is_forbidden(self):
        root = self.build()
        (root / MODULE.WORKFLOW_FILES[0]).write_text("on:\n  schedule:\n    - cron: '0 0 * * *'\n", encoding="utf-8")
        (root / MODULE.WORKFLOW_FILES[1]).write_text("on:\n", encoding="utf-8")
        gates = self.evaluate(root)
        self.assertFalse(self.gate(gates, "data workflows manual-only").ok)

    def test_main_prints_gate_format_and_final_status_exit(self):
        result = MODULE.PreflightResult((MODULE.Gate("example", "yes", "no", "fixture", False),), "BLOCKED")
        original = MODULE.run_preflight
        MODULE.run_preflight = lambda **_: result
        output = StringIO()
        try:
            with redirect_stdout(output):
                exit_code = MODULE.main(["--repo-root", "."])
        finally:
            MODULE.run_preflight = original
        self.assertEqual(exit_code, 1)
        self.assertEqual(output.getvalue().splitlines(), ["[FAIL] example expected=yes actual=no source=fixture", "BLOCKED"])

        ready = MODULE.PreflightResult((MODULE.Gate("example", "yes", "yes", "fixture", True),), "READY")
        MODULE.run_preflight = lambda **_: ready
        output = StringIO()
        try:
            with redirect_stdout(output):
                exit_code = MODULE.main(["--repo-root", "."])
        finally:
            MODULE.run_preflight = original
        self.assertEqual(exit_code, 0)
        self.assertEqual(output.getvalue().splitlines(), ["[OK] example expected=yes actual=yes source=fixture", "READY"])

    def test_preflight_is_read_only(self):
        tracked = [
            pathlib.Path("scripts/preflight_current_basho.py"),
            pathlib.Path("scripts/preflight_current_basho_test.py"),
            pathlib.Path("public/api/v1/banzuke.json"),
            pathlib.Path("public/api/v1/torikumi.json"),
            pathlib.Path("app/lib/archives-data.ts"),
            pathlib.Path("app/lib/archive-basho-data.ts"),
            pathlib.Path("app/lib/archive-months.ts"),
            pathlib.Path("app/lib/archive-route-index.generated.ts"),
            pathlib.Path("app/lib/torikumi-routes.ts"),
            pathlib.Path("public/_redirects"),
        ]
        before = {path: path.read_bytes() for path in tracked}
        schedule = (FIXTURES / "annual-schedule-202609.html").read_text(encoding="utf-8")
        banzuke = json.loads((FIXTURES / "banzuke-202609.json").read_text(encoding="utf-8"))
        MODULE.run_preflight(root=pathlib.Path("."), schedule_html=schedule, banzuke_payload=banzuke)
        after = {path: path.read_bytes() for path in tracked}
        self.assertEqual(before, after)


if __name__ == "__main__":
    unittest.main()
