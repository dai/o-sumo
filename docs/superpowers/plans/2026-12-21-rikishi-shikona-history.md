# 力士プロフィール「しこ名履歴」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 十両以上の力士の自前プロフィールページに、相撲協会プロフィールのしこ名履歴（名前の並びのみ）を表示する。

**Architecture:** 既存の Python スクレイパーが協会ページから読み取っている `shikonaHistory` を、改名のある力士だけプロフィール JSON に書き出し、React プロフィールページが任意フィールドとして表示する。

**Tech Stack:** Python 3 (unittest), TypeScript, React, Vitest, react-i18next

**Spec:** `docs/superpowers/specs/2026-12-21-rikishi-shikona-history-design.md`

## Global Constraints

- 表示は名前の並びのみ（日付・場所は出さない）。区切りは ` → `。
- `shikonaHistory` は 2 件以上のときだけ JSON に書き、UI にも出す。1 件のみ・未取得のときはフィールドも表示もなし。
- 対象は現行のプロフィール生成対象（幕内・十両）のみ。新しい取得対象は増やさない。
- i18n は ja / en 両方に追加（ja: `しこ名履歴`、en: `Shikona history`）。
- ユーザーが明示的に求めない限りコミットしない。

## Review Focus

- `shikonaHistory` が空配列や 1 件のみの JSON でも「しこ名履歴」行が出ないこと。
- 既存のプロフィール JSON（フィールドなし）でもページが壊れないこと。
- 名前の順序が協会ページの並び（古い順）のままであること。

---

### Task 1: プロフィール JSON に `shikonaHistory` を書き出す

**Files:**
- Modify: `scripts/update_sumo_data.py` (`write_rikishi_json`, around line 2235)
- Test: `scripts/update_sumo_data_parser_test.py`

**Interfaces:**
- Produces: `public/api/v1/rikishi/{id}.json` に任意フィールド `shikonaHistory: string[]`（古い順、2 件以上のときのみ）。

- [ ] **Step 1: Write the failing test**

`scripts/update_sumo_data_parser_test.py` に `WriteRikishiJsonTest(unittest.TestCase)` を追加する。`tempfile.TemporaryDirectory` で `api_dir` を作り、`mock.patch.object(MODULE, "API_DIR", api_dir)` で `MODULE.write_rikishi_json` を呼ぶ。入力:

```python
rikishi_list = [
    {"id": 3622, "name": "霧島", "yomi": "きりしま", "currentRank": "大関",
     "profileUrl": "https://www.sumo.or.jp/ResultRikishiData/profile/3622/"},
    {"id": 4227, "name": "大の里", "yomi": "おおのさと", "currentRank": "横綱",
     "profileUrl": "https://www.sumo.or.jp/ResultRikishiData/profile/4227/"},
]
profiles = {
    3622: {"shikonaHistory": ["霧馬山", "霧島"], "boutHistory": []},
    4227: {"shikonaHistory": ["大の里"], "boutHistory": []},
}
```

検証: `api_dir / "rikishi" / "3622.json"` を読み、`data["shikonaHistory"] == ["霧馬山", "霧島"]`、`"shikonaHistory" not in` `4227.json`。

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest scripts.update_sumo_data_parser_test -k WriteRikishiJsonTest -v`
Expected: FAIL（`shikonaHistory` キーが無い）

- [ ] **Step 3: Implement in `write_rikishi_json`**

`profile_json` 組み立ての直後に追加:

```python
shikona_history = profile_data.get("shikonaHistory", [])
if isinstance(shikona_history, list) and len(shikona_history) >= 2:
    profile_json["shikonaHistory"] = [str(name) for name in shikona_history]
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest scripts.update_sumo_data_parser_test -k WriteRikishiJsonTest -v`
Expected: PASS

### Task 2: 型とプロフィールページ表示

**Files:**
- Modify: `app/lib/rikishi-profile.ts` (`RikishiProfileDetail`)
- Modify: `app/rikishi/RikishiProfilePage.tsx`（`rikishi-profile-fields` の「番付」の直後）
- Modify: `src/locales/ja/common.json`, `src/locales/en/common.json`（`rikishi.shikonaHistory`）
- Test: `app/rikishi/page.test.tsx`

**Interfaces:**
- Consumes: Task 1 の JSON フィールド `shikonaHistory?: string[]`。
- Produces: `RikishiProfileDetail.shikonaHistory?: string[]`、i18n キー `rikishi.shikonaHistory`。

- [ ] **Step 1: Write the failing test**

`app/rikishi/page.test.tsx` の `mockFetch` を `mockFetch(profileOverrides: Partial<typeof profileDetail> = {})` にして `profileDetail` に `{ ...profileDetail, ...profileOverrides }` を返すよう変更。テストを 2 件追加:

1. `mockFetch({ shikonaHistory: ['霧馬山', '霧島'] })` で `/rikishi/3842` を描画 → `await screen.findByText('しこ名履歴')` と `screen.getByText('霧馬山 → 霧島')` が存在。
2. `mockFetch()`（上書きなし）で描画 → `await screen.findByRole('heading', { level: 1, name: '豊昇龍' })` の後、`screen.queryByText('しこ名履歴')` が null。

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- app/rikishi/page.test.tsx`
Expected: 追加テストが FAIL

- [ ] **Step 3: Implement**

- `app/lib/rikishi-profile.ts`: `RikishiProfileDetail` に `shikonaHistory?: string[];` を追加。
- `RikishiProfilePage.tsx`: `ProfileField label={t('rikishi.rank') ...}` の直後に:

```tsx
{profile.shikonaHistory && profile.shikonaHistory.length >= 2 ? (
  <ProfileField
    label={t('rikishi.shikonaHistory')}
    value={profile.shikonaHistory.join(' → ')}
  />
) : null}
```

- locales: `rikishi.shikonaHistory` を ja `しこ名履歴`、en `Shikona history` で追加。

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- app/rikishi/page.test.tsx` と `npm run typecheck`
Expected: PASS

### Task 3: 既存プロフィール JSON の再取得と確認

- [ ] **Step 1: Run the profile refresh**

Run: `python scripts/update_sumo_data.py --rikishi-only`
（協会ページへの通信を伴う。失敗した力士の既存 JSON は保持される。）

- [ ] **Step 2: Verify**

- `git status --short public/api/v1/rikishi/` で変更された JSON を確認。
- 改名のある力士（例: 琴櫻 3661）の JSON に `"shikonaHistory": ["琴鎌谷", "琴ノ若", "琴櫻"]` があること、改名のない力士（例: 大の里 4227）にキーがないことを確認。
- `npm run typecheck` と `npm test` と `python -m unittest scripts.update_sumo_data_parser_test` が通ることを確認。
