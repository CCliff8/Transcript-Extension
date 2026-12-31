# Project state
Last updated: 2026-12-31, Claude Opus 5.5 (end-sesh, from the repo as of commit 079b390)

## What it is
Transcript Downloader: browser extension (Firefox, Zen, Chromium) that saves a video's subtitles or an article's text as .md or .txt, for a second brain or AI agents. Public repo (MIT), version 1.0.1.

## How the owner wants to work here
- Claude `Co-Authored-By` lines in commits are fine (decided 2026-12-30).
- Store developer name is Side Projects; no personal details in the repo.
- Everything in the repo in English.

## Layout
- `extension/background.js`: message handlers (scan, transcript, page) and the download.
- `extension/lib/`: `sources.js` (find videos and load cues), `page.js` (functions injected into the page), `sniffer.js` (records subtitle/playlist URLs per tab, batched writes to `storage.session`), `parse.js` (VTT/SRT, YouTube json3, HLS), `format.js` (paragraphs, frontmatter, file names), `settings.js`.
- `extension/popup.*`, `options.*`, `ui.css`; `vendor/` = Readability 0.6.0 and turndown 7.2.5, unmodified.
- `scripts/build.js`: builds `dist/{firefox,chrome}` and the two zips (Firefox drops `service_worker`, Chrome drops `scripts` and `browser_specific_settings`).
- `docs/`: popup screenshot, `firefox-listing.md` (listing text and reviewer notes), `store/` (Chrome Web Store screenshot and promo tile).

## Decisions (and why)
- Uses existing subtitles, no speech recognition: simpler, no server. Videos without subtitles are out of scope.
- No data collection; files stay on the user's disk. Both stores declare "no data collected".
- Access to all sites is needed: subtitle requests happen before the click and on other domains (X CDN, embedded YouTube). It makes Chrome reviews slower.
- Firefox add-on ID `transcript-downloader@sideprojects` must never change.
- YouTube captions are read in the page's MAIN world; when YouTube requires the `pot` token, it is taken from the player's own request (captions briefly turned on, muted play if idle).
- X: subtitles come from the HLS master playlist matched to the video by media ID; fallback is X's public embed service.
- The popup shows only the video being watched; on X feeds "Save page text" is hidden.

## Done and working
- YouTube, X, HTML5/HLS video and normal web pages; tested in Chromium (Playwright) and Zen (Selenium).
- 1.0.1: performance pass (batched sniffer writes, parallel lookups, segment download pool), same output as 1.0.0.
- Firefox (AMO) listing live, with icon. 1.0.1 was uploaded after 1.0.0; its review result is not recorded.
- Chrome Web Store: 1.0.1 submitted 2026-12-25 with permission justifications, privacy tab and store images; in-depth review expected.
- Checks on 2026-12-31: `npm test` 10/10, build OK, oxlint clean.

## In progress / known problems
- Chrome Web Store review pending; result not recorded.
- Each store update needs a new version in `extension/manifest.json` and `package.json`, `npm run build`, then upload of each zip (AMO: "Upload New Version"). Stores reject a version number already uploaded; AMO never pulls from GitHub.
- Ideas proposed but not approved yet (so not in a backlog): Spotify podcast transcripts read from the web player's transcript panel; asking for site access only when needed (optional host permissions) to ease Chrome reviews; formatting improvements (YouTube chapters as headings, speaker changes, removing [music] tags).
- No uncommitted or unpushed changes at the time of writing.

## Next step
Check the Chrome Web Store review result (email to the publisher contact address) and the AMO status of 1.0.1.
