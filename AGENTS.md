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
- If an idea is approved but not built now, add it to `BACKLOG.md` (template in `myskills/templates/`). Before building a backlog item, check its status, the commits (`git log --grep <ID>`) and the code. When done, set it to `fatta` and put the ID in the commit message.

## Checks
Run before saying a task is done: `npm test && npm run build`; lint: `npx --yes oxlint@1.100.0 -D correctness -A no-useless-escape -A no-unused-expressions -A no-useless-spread -A unicorn/no-new-array --ignore-pattern 'extension/vendor/**' extension scripts tests`.

## Safety
- Never force-push.
- Never delete anything outside this project.
- Never commit or print secrets (`.env`, tokens, credential files, personal data).
