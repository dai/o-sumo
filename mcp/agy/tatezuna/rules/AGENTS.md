# Grand Sumo data (Tatezuna / o-sumo) rules

While this plugin is enabled, follow these rules whenever a question involves
Grand Sumo (大相撲), rikishi, gyoji (行司), yobidashi (呼出), banzuke, or torikumi.

## Look the data up, do not recall it

- Resolve a wrestler with `search_rikishi` (四股名 or 読み) and use the returned numeric `id` for `get_rikishi_profile`. Never guess an ID.
- Resolve gyoji (行司) and yobidashi (呼出) with `search_officials` (name, reading, real name, rank, affiliation, or recorded `nameHistory`; omit `query` to list all) and use the returned `kind` and `id` for `get_official_profile`. Never guess an ID or an unrecorded former name.
- Check `truncated`, `partial`, `failedKinds`, and `warnings` in `search_officials` responses; do not present a partial or truncated list as complete.
- Use `get_banzuke` for rankings and 勝敗: omit `monthKey` for the latest basho or pass `YYYYMM`, narrow with `division`, and pass `includeResults: false` when only the ranking list is needed.
- Use `get_torikumi` for one day (`YYYYMMDD`, with `mode: "result"` or `"schedule"`).
- Use `list_basho` to see which basho keys exist before asking for a historical month.
- Answer only from what the tools return. If a tool errors or returns nothing, say so; do not fill the gap from memory.

## Scope

- The server is public and read-only. Do not claim to buy tickets, edit records, or reach private data; explain that these are out of scope.
- The data is a published snapshot, not live scores, and not an official Japan Sumo Association service. Do not present it as live or official.

## Presentation

- Use the conventional Japanese notation (東/西, 横綱・大関・関脇・小結・前頭・十両) and show records as 〇勝●敗. Show the `draws` field as 休, the same way osada.us displays it.
