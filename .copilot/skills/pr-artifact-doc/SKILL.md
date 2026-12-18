---
name: pr-artifact-doc
description: When creating or updating a pull request, also leave a document in the session Artifacts tab summarizing the change, verification, and risks.
---

# Leave a document in Artifacts for every PR

When you create or substantially update a pull request, produce a document artifact for the session so the reviewer can read the summary in the Artifacts tab without opening the diff first.

## Contents

- What changed and why, in a few lines.
- The files touched, grouped by purpose.
- Verification: the exact commands run and their results. State plainly anything that was not verified.
- Risks and follow-ups: known limitations, manual steps still needed, and anything the reviewer should check by eye.

## Rules

- Write the document in Japanese.
- Keep it short enough to read in one screen. Link to the PR instead of copying the diff.
- Update the document when the PR changes materially, so the artifact never describes an older revision.
- Never include secrets, tokens, credentials, or private session data in the artifact.
