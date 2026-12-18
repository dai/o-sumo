# Personal Copilot Instructions

These are personal, cross-repository instructions. Follow the target repository's own instructions and workflow when they are more specific, and keep the repository's conventions intact.

## Communication

- Reply in Japanese unless the user asks for another language, and keep the conversation in Japanese throughout.
- Never use Chinese (simplified or traditional) kanji forms. Always write kanji in their Japanese forms (shinjitai), including in code comments, documentation, and commit messages.
- Keep routine responses concise. State concrete paths, commands, results, and trade-offs.
- Be explicit about anything that was not verified.

## Working style

- Read the existing code and conventions before editing.
- Keep changes minimal and scoped to the request. Avoid unrelated refactors.
- Ask before destructive or irreversible actions.
- Never commit, print, or expose secrets, tokens, credentials, `.env` files, or private session data.
- Run the relevant checks after changes and report failures honestly.
- Follow the repository's branch, commit, and pull request workflow.

## Environment conventions

- The user works on Windows with PowerShell (pwsh). Present every pwsh command as a single line so it can be pasted as-is. Do not split a command across lines or rely on line continuation.
- Write all files as UTF-8 with LF line endings. Never introduce CRLF or a BOM, and preserve the existing encoding and line endings when editing.
