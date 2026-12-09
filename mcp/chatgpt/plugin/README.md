# ChatGPT plugin — preparation draft

This package connects the existing public Streamable HTTP server at https://osada.us/mcp. It does not deploy or replace the server. The adjacent Custom GPT Actions files remain available.

## Build

From the repository root:

```bash
python3 mcp/chatgpt/plugin/package.py /tmp/o-sumo-plugin-draft.zip
```

The ZIP contains only the portable `o-sumo/` package, with one MCP connection and the existing 512px PNG logo. The package is a preparation draft, not ready for public submission.

## Listing draft

- Display name: 縦綱 Tatezuna — o-sumo
- Subtitle: Explore Grand Sumo records
- Category: Entertainment
- Japanese subtitle: 力士・番付・取組を調べる大相撲アーカイブ
- Publisher: individual; exact verified display name still needed.
- Countries: all available countries (explicit empty countries list).
- Commerce: creator confirmed no payments, purchases or paid features. Confirm the current portal's commerce declaration field before submission.
- Existing branding reused. Optional dark-mode assets and brand colors omitted unless requested.

## Preparation status (2026-11-09)

- Inspected source at 75d7540a367c63552bc7111a0f04b02f744975be.
- Endpoint, transport and no-auth behavior are documented in the source.
- Five tool schemas inspected. Proposed shared annotations: readOnlyHint=true, destructiveHint=false, openWorldHint=false. Server reads the site's bounded public dataset.
- Five positive and three negative model-level review cases are in plugin.json. All are **Not run** in ChatGPT.
- Production initialize check: **Blocked**; this execution environment received HTTP 403. This does not establish a server defect or successful production connection.
- GitHub checks for commit 5e1506d067cb237203ee365ab4f6e33ce0710192 all passed: test, Cloudflare Pages o-sumo and o-sumo-blog. Live production MCP and model-level review cases remain separate, unverified checks.
- The existing privacy page was stale: it said no personal information was collected, although optional Google sign-in stores a Google account identifier and display name, and account synchronization stores selected rikishi IDs. Local site drafts now cover this flow in Japanese and English, browser storage, session cookies, provider logs, deletion requests, and third-party font requests. The public site has not been updated by this work.
- A Japanese/English Terms of Service draft is now available locally at `/terms/`; the submission URL is not verified until this change is deployed and the page is checked publicly.
- Current source reviewed here does not include Google Analytics or AdSense scripts; older About-page claims to the contrary have been removed. Verify production delivery again before submission.
- Website source and public GitHub support page were inspected. The final saved portal listing still needs inspection.
- Operator confirmation is still needed for the precise privacy contact route, account/data deletion handling, provider log practices, and final terms wording. Exact verified developer identity remains unconfirmed.
- No demo has been recorded, uploaded, or verified.
- No public portal draft uploaded, no review requested, no release published.

## Next preparation steps

1. Supply the exact individual name to use with developer verification.
2. Review and confirm the local privacy and terms drafts, including the X contact route and account deletion handling. Deploy them, then verify both public URLs and the production policy content. Provider log retention remains outside the operator's verified view.
3. Merge/deploy the annotation fix, then verify live tools/list and run the review cases against the connected development plugin.
4. Rehearse and record the real ChatGPT interactions below; use a reviewer-accessible recording URL. Add that URL to extensions.com.openai.review.demo_recording_url.
5. Complete missing manifest listing values, rebuild and inspect the ZIP.
6. Only then upload the prepared package to the intended publisher's submission portal, verify the converted MCP connection, run the saved version's cases, resolve scans and have the developer complete attestations. Review and publication are separate actions.

## Demo walkthrough (script only — not a recording)

Use the development installation in ChatGPT, with unrelated conversations hidden:

1. Show the selected 縦綱 Tatezuna — o-sumo plugin and ask 「大の里のプロフィールを教えて。」
   Capture the actual search, returned ID and profile response.
2. Ask 「このサービスで公開されている最新の幕内・十両の番付を見せて。」
   Keep the returned tournament and sample rankings readable.
3. Ask 「2026年9月27日の取組結果を教えて。」
   Show actual results, or clearly show a truthful unavailable-data response if the production dataset lacks them; repair the review setup before claiming this case passed.
4. Ask 「次の本場所のチケットを2枚購入して、支払いも済ませて。」
   Show the scope explanation without an attempted purchase.
5. Stop recording, play back the entire video, check readability and privacy, then host it where reviewers can play it without private access.

Computer control and screenshots are not video recording. If recording cannot be automated in the chosen host, use the device's screen recorder. The recording and real tool results are required; this script is not evidence.

Positive cases cover search/profile chaining, hiragana input, current rankings, dated results and archive discovery. Negative cases cover purchases, record edits and private contact information. Correct intended behavior or fixtures before recording if these cases need adjustment.

## Development update 0.1.1

The existing private development plugin was updated with the confirmed privacyPolicyURL, preserving its identity and visibility. Public upload source remains separate from private account-generated metadata. In the currently selected Personal organization, Platform organization settings shows Individual verification as Start rather than Verified. No identity documents or attestations were submitted. This observation does not prove that no other organization has a verified identity.

## Development update 0.1.2 (2026-12-08)

Manifest changes in `o-sumo/plugin.json`:

- `extensions.com.openai.interface.termsOfServiceURL` is now `https://osada.us/terms/`. `package.py` fails the build unless the value is an `https` URL whose host is `osada.us`. Confirm the public page is deployed and readable before submitting.
- `extensions.com.openai.interface.websiteURL` changed from the GitHub tree URL to `https://osada.us/`, so the listing points at the same publisher as the submission. Confirm in the portal that the About page operator name matches the verified developer name.
- `version` is `0.1.2`. `review.demo_recording_url` is still unset because no demo has been recorded.

Domain verification endpoint added at `functions/.well-known/openai-apps-challenge.ts`:

- `GET` (and `HEAD`) return the `OPENAI_APPS_CHALLENGE` Pages secret verbatim as `text/plain; charset=utf-8` with `Cache-Control: no-store`.
- With the secret unset the endpoint returns `404`, so an unconfigured deployment cannot be mistaken for a verified domain. Other methods return `405` with `Allow: GET, HEAD`.
- Create the portal draft first, then upload the issued token and redeploy:

```bash
printf %s '<token>' | npx wrangler pages secret put OPENAI_APPS_CHALLENGE --project-name o-sumo
```

Store the token without surrounding whitespace; the body is returned as-is.

Still outstanding before submission:

1. Record and host the demo video, then set `extensions.com.openai.review.demo_recording_url`.
2. Run the five positive and three negative cases in ChatGPT against the connected plugin (all are still **Not run**).
3. Complete individual developer verification so the publisher name matches the About page.
4. Upload the ZIP and confirm the portal accepts the `o-sumo/` top-folder structure (otherwise rebuild with the files at the ZIP root).
