# Field Map (o-sumo API v1)

## `/api/v1/banzuke.json`

- `bashoName: string`
- `year: string`
- `updatedAt: YYYY-MM-DD`
- `makuuchi: RankGroup[]`
- `juryo: RankGroup[]`

`RankGroup`:

- `title: string`
- `east: Rikishi[]`
- `west: Rikishi[]`

`Rikishi`:

- `id: number`
- `name: string`
- `yomi: string`
- `rank: string`
- `side: "east" | "west"`
- `wins/losses/draws: number`
- `results: ("win" | "loss" | "draw" | null)[]`
  - `null` means unsettled or unknown and is excluded from `wins` / `losses` / `draws` totals.
- `profileUrl: string`
- `memo: string`

## `/api/v1/torikumi.json`

- `bashoName: string`
- `year: string`
- `updatedAt: YYYY-MM-DD`
- `resultUpdatedAt: YYYY-MM-DD`
- `scheduleUpdatedAt: YYYY-MM-DD`
- `today: { makuuchi: DivisionCard, juryo: DivisionCard } | null`
- `tomorrow: { makuuchi: DivisionCard, juryo: DivisionCard } | null`
  - `null` before opening day or when there is no bout day
- `resultDays: DayArchive[]`
- `scheduleDays: DayArchive[]`

`DivisionCard`:

- `day: number`
- `dayName: string`
- `dayHead: string` (e.g. `"初日： 2027年1月10日(日)"`; Gregorian year)
- `division: string`
- `matches: Match[]`

`Match`:

- `division: string`
- `boutNo: number`
- `eastName/westName: string` (kana shikona, e.g. `"たまわし"`; resolve kanji via profile URL ID + `banzuke.json`)
- `eastYomi/westYomi: string` (currently empty)
- `eastEnglish/westEnglish: string` (currently empty)
- `eastRank/westRank: string` (e.g. `"前頭十六枚目"`; `banzuke.json` uses `"前頭16"`)
- `eastProfileUrl/westProfileUrl: string`
- `kimarite: string`
- `winner: "east" | "west" | null`

`DayArchive`:

- `day: number`
- `isoDate: YYYY-MM-DD`
- `pathDate: YYYYMMDD`
- `label: string`
- `dayHead: string`
- `status: "published" | "pending"`
- `statusMessage: string | null`
- `data: { makuuchi: DivisionCard, juryo: DivisionCard }`
