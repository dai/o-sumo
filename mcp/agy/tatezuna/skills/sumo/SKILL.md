---
name: sumo
description: >-
  Look up Grand Sumo (大相撲) data from the public Tatezuna MCP server: search
  rikishi by shikona or reading, read wrestler profiles and career records,
  search or list gyoji (行司) and yobidashi (呼出) including recorded nameHistory,
  get makuuchi and juryo banzuke rankings, daily torikumi results or schedules,
  and the list of archived basho. Use when the user asks about sumo wrestlers,
  gyoji, yobidashi, rankings, bout results, or tournaments.
---

# Grand Sumo (大相撲) skill

This skill explains how to use the seven read-only tools exposed by the public
Tatezuna MCP server (`https://osada.us/mcp`), bundled with this plugin. The
server needs no authentication. Antigravity namespaces the bundled server as
`tatezuna_o-sumo`, so tool names may appear with that prefix.

## Tools

| Tool | Purpose |
| --- | --- |
| `search_rikishi` | Search rikishi by 四股名 (shikona) or 読み (yomi). |
| `get_rikishi_profile` | Profile and career record for one rikishi ID. |
| `search_officials` | Search gyoji (行司) and yobidashi (呼出) by name, reading, real name, rank, or affiliation. |
| `get_official_profile` | Detailed profile for one gyoji or yobidashi by kind and ID. |
| `get_banzuke` | Makuuchi and juryo rankings for the latest or a given basho. |
| `get_torikumi` | Bout results or schedule for one day. |
| `list_basho` | Current basho and the archived basho that exist. |

### `search_rikishi`

- `query` (string, required): shikona or reading in Japanese, for example `"大の里"` or `"おおのさと"`.
- Returns up to 20 matches with `id`, `name`, `yomi`, `currentRank`, `profileUrl`, and `apiUrl`.

### `get_rikishi_profile`

- `id` (integer, required): the numeric ID returned by `search_rikishi` or `get_banzuke`, for example `4227`. Never guess an ID.
- Returns `birthDate`, `height`, `weight`, `shusshin` (birthplace), `debut`, `careerStats` (`wins`, `losses`, `draws`), `photoUrl`, `sourceUrl`, and `updatedAt`. The `draws` field is displayed as 休.

### `search_officials`

- `query` (string, optional): name, reading, real name, rank, affiliation, or recorded former name (`nameHistory`), for example `"市造"`, `"いちぞう"`, `"木村城之介"`, or `"木村悟志"`. Normalization ignores spaces, full/half-width differences, and hiragana/katakana differences. Omit `query` to return the full directory for the selected `kind`.
- `kind` (string, optional, default `"all"`): `"gyoji"`, `"yobidashi"`, or `"all"`.
- Returns `count`, `total`, `truncated`, and `matches` (each with `id`, `kind`, `name`, `yomi`, `realName`, `rank`, `rankCode`, `affiliation`, `nameHistory` when recorded, `profileUrl`, and `apiUrl`). Queries are capped at 50 results (`truncated: true` when `total > count`); omitting `query` returns all entries without truncation.
- If one kind's directory fails to load during `kind: "all"`, the response sets `partial: true`, `failedKinds`, and `error` (flagged with `isError: true`) so clients do not treat it as a complete list. If `officials-name-history.json` is unavailable, `warnings` notes that `nameHistory` was not searched.

### `get_official_profile`

- `kind` (string, required): `"gyoji"` or `"yobidashi"`.
- `id` (integer, required): numeric ID returned by `search_officials`, for example `1949` (`yobidashi`) or `2329` (`gyoji`). Never guess an ID.
- Returns `birthDate`, `birthplace`, `adoptedAt`, `nameHistory` (when recorded in official data), `sourceUrl`, `profileUrl`, and `apiUrl`.

### `get_banzuke`

- `monthKey` (string, optional, `YYYYMM`, for example `"202609"`): omit for the latest published basho.
- `division` (string, optional, default `"all"`): `"makuuchi"`, `"juryo"`, or `"all"`.
- `includeResults` (boolean, optional, default `true`): set `false` when only the ranking list is needed, to omit each rikishi's day-by-day results.
- Returns the basho name, year, `updatedAt`, and the divisions with East/West rikishi, their 勝敗 (wins, losses, and `draws`, displayed as 休) and per-day results.

### `get_torikumi`

- `pathDate` (string, required, `YYYYMMDD`, for example `"20260927"`).
- `mode` (string, optional, default `"result"`): `"result"` for completed bouts, `"schedule"` for bouts that have not been fought yet.
- `division` (string, optional, default `"all"`): `"makuuchi"`, `"juryo"`, or `"all"`.
- Returns the day label, publication `status`, and the bouts with both rikishi, their ranks, the 決まり手 (kimarite) and the winner when known.

### `list_basho`

- No parameters.
- Returns the current basho and the archive, each with its `YYYYMM` ID, name, and page/API URLs.

## Workflows

### 1. A specific wrestler

1. Call `search_rikishi` with the shikona or reading from the question.
2. Take the `id` from the matching entry. If several match, list them and ask which one, or pick the one whose `currentRank` fits the question.
3. Call `get_rikishi_profile` with that `id`.
4. Present 四股名, current rank, 出身地, 身長・体重, 初土俵, and 通算成績 (勝敗休).

### 2. Current or historical banzuke

1. For "latest" or "current", call `get_banzuke` without `monthKey`. Identify the basho from the response instead of assuming the current calendar month is published.
2. For a named basho (for example 2026年9月場所), pass `monthKey: "202609"`. If unsure which keys exist, call `list_basho` first and use an ID it returned.
3. Use `division` to return only 幕内 or only 十両, and `includeResults: false` when the user wants the ranking list without the day-by-day results.
4. Show 東/西 and the rank (横綱, 大関, 関脇, 小結, 前頭, 十両), and 勝敗 as 〇勝●敗, with `draws` shown as 休.

### 3. Results or schedule for a day

1. Convert the date to `YYYYMMDD` and call `get_torikumi` with `mode: "result"` for finished bouts or `mode: "schedule"` for upcoming ones.
2. Check `status` in the response. If the day has no published data, say so; do not reconstruct bouts from memory.

### 4. Which tournaments are available

1. Call `list_basho`.

### 5. Gyoji (行司) and yobidashi (呼出)

1. To search by name, reading, real name, rank, affiliation, or recorded former name, call `search_officials` with `query` and optional `kind` (`"gyoji"`, `"yobidashi"`, or `"all"`).
2. To list all officials for a kind (or both), omit `query`.
3. Check `truncated` (when searching) and `partial` / `failedKinds` / `warnings`. Do not present a partial result as complete.
4. Call `get_official_profile` with the returned `kind` and `id` for details and `sourceUrl`.
5. If a former name is not present in `nameHistory`, state that it is not recorded in the official snapshot instead of guessing.
2. Report the current basho and the archived ones with their `YYYYMM` keys.
3. When the user then asks for one of them, pass that exact `monthKey` to `get_banzuke`.

## Answering rules

- Answer only from what the tools return. When a tool reports an error or an empty result, say so instead of filling the gap.
- Show the `draws` field as 休, the same way osada.us displays it.
- The dataset is a published snapshot, not live scores, and it is not an official Japan Sumo Association service. Do not describe it as live or official.
- The server is read-only. Ticket purchases, edits to wrestler records, and private contact details are out of scope: explain that, and do not call tools to imitate them.
- Search terms and tool arguments are sent to `https://osada.us/mcp`. Do not send credentials or local file contents.
