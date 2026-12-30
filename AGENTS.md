# Transcript Downloader

Browser extension (Firefox, Zen, Chromium) that saves video transcripts and article text as `.md` or `.txt`.

## Layout
- `extension/`: the extension; `lib/` logic, `vendor/` third-party code (do not edit)
- `tests/`, `scripts/build.js`
- `PRIVACY.md`

## Run
- Load `extension/` unpacked, no build needed
- `npm test`, `npm run build`

## Rules
- No server, account or data collection

See `README.md` for details.

## Sessions
- At start, read `STATE.md`.
- After each significant task, and on `end-sesh`, rewrite `STATE.md`: the whole current state, not a log.
- For a non-trivial feature, write a spec first (`write-feature-spec`, saved in `specs/`) and code only after approval.

## Checks
Run before saying a task is done: `npm test && npm run build`

## Commits
No AI attribution or `Co-Authored-By` lines.

## Safety
- Never force-push.
- Never delete anything outside this project.
- Never commit or print secrets (`.env`, tokens, credential files, personal data).
