# 縦綱 Tatezuna — o-sumo (Antigravity plugin)

A Google Antigravity plugin (version 0.2.0) that looks up Grand Sumo banzuke rankings, daily torikumi results, rikishi profiles, and gyoji/yobidashi directories from the public osada.us MCP server (`https://osada.us/mcp`, version 1.1.0). No authentication, API key, or account is required, and the server is read-only.

[日本語](./README.md)

## Requirements

Works with the plugin feature of Antigravity App, Antigravity CLI, and Antigravity IDE. The server is a public HTTPS Streamable HTTP endpoint, so there is nothing to configure after installation: no API key, no sign-in.

## Install

Marketplace status: **partner intake form submitted; not yet listed**. To try it locally, clone the repository and point the CLI at the plugin folder:

```bash
git clone https://github.com/dai/o-sumo.git
cd o-sumo
agy plugin validate --strict ./mcp/agy/tatezuna
agy plugin install ./mcp/agy/tatezuna
agy plugin list
```

The Marketplace install command will be added here once the plugin is published.

## Usage

After installing, use the starter prompts on the plugin detail page, or just ask in natural language:

- "Tell me Onosato's (大の里) profile and career record."
- "Show the latest published makuuchi and juryo banzuke."
- "Look up yobidashi Ichizo (市造) and gyoji Kimura Jonosuke (木村城之介), including recorded former names."
- "List the past basho that are available."
- "What were the torikumi results for 27 September 2026?"
- "List all gyoji and yobidashi."

## Tools (7)

| Tool | Purpose | Main arguments |
| --- | --- | --- |
| `search_rikishi` | Search rikishi by shikona or reading (up to 20 results) | `query` (required) |
| `get_rikishi_profile` | Get a profile and career record by rikishi ID | `id` (required, integer) |
| `search_officials` | Search gyoji and yobidashi by name, reading, real name, rank, affiliation, or recorded `nameHistory` (normalized for spaces, width, and hiragana/katakana). Omit `query` to list all officials for the selected kind. Searches return up to 50 matches with `total`, `count`, and `truncated`. | `query` (optional), `kind` (`gyoji` / `yobidashi` / `all`) |
| `get_official_profile` | Get a gyoji or yobidashi profile (including official `sourceUrl` and `nameHistory` when recorded) by kind and ID | `kind` (required), `id` (required, integer) |
| `get_banzuke` | Get the latest or a historical makuuchi and juryo banzuke | `monthKey` (`YYYYMM`), `division`, `includeResults` |
| `get_torikumi` | Get bout results or the schedule for one day | `pathDate` (required, `YYYYMMDD`), `mode`, `division` |
| `list_basho` | List the current and archived basho | none |

Antigravity namespaces the bundled server as `tatezuna_o-sumo`, so tool names may appear with that prefix.

## MCP server

- Endpoint: `https://osada.us/mcp`
- Transport: Streamable HTTP (public HTTPS)
- Authentication: none (no OAuth, no API key, no prompted variables)
- Access: read-only

## Data scope and caveats

- The data is a published snapshot, not live results.
- This is not an official Japan Sumo Association service.
- Available tournaments, dates, and fields depend on the published dataset. Use `list_basho` to see which basho exist.
- Former-name search for officials uses only `nameHistory` recorded in published official profiles; unrecorded former names are never guessed (currently recorded for 41 gyoji and none of the yobidashi profiles).
- If `search_officials` fails to load one kind's directory index, it returns `partial: true`, `failedKinds`, and `error` (flagged with MCP `isError: true`) rather than presenting a partial list as complete.
- Ticket purchases, edits to wrestler records, and private contact details are out of scope.

## Privacy

- Only search terms and tool arguments are sent, to `https://osada.us/mcp`.
- No credentials and no local file contents are sent.
- The plugin contains only configuration files and documentation; it ships no scripts or executable code.
- Site policies: [Privacy policy](https://osada.us/privacy/) · [Terms of service](https://osada.us/terms/)

## Files

- `plugin.json`: manifest (metadata and starter prompts)
- `mcp_config.json`: connection settings for the osada.us MCP server
- `skills/sumo/SKILL.md`: skill for Grand Sumo data lookups
- `rules/AGENTS.md`: always-on rule while the plugin is enabled
- `assets/logo.png`: plugin icon (512×512, transparent background)
- `README.md` / `README_en.md`: this documentation (Japanese / English)

## Links

- [Usage and example requests](https://osada.us/agents/en)
- [Technical reference](https://github.com/dai/o-sumo/blob/main/docs/agent-ready.md#mcp-servers)
- [Setup for other clients](https://github.com/dai/o-sumo/blob/main/mcp/README.md)
- [Issues and requests](https://github.com/dai/o-sumo/issues)

## License

MIT
