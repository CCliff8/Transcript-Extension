# Project state
Last updated: 2026-12-30, Claude (from the project's chat history, README and git log)

## What it is
Transcript Downloader: browser extension (Firefox, Zen, Chromium) that saves a video's subtitles or an article's text as .md or .txt, for a second brain or AI agents. Public repo.

## How the owner wants to work here
- Claude `Co-Authored-By` lines in commits are fine (decided 2026-12-30).
- Store developer name is Side Projects; do not put personal details in the repo.
- Everything in the repo in English.

## Decisions (and why)
- Uses existing subtitles, no speech recognition: simpler and no server.
- No data collection; files stay on the user's disk.
- Access to all sites is needed (subtitle requests happen before the click and on other domains).
- Firefox add-on ID `transcript-downloader@sideprojects` must never change.

## Done and working
- YouTube, X, HTML5/HLS video and normal web pages.
- Version 1.0.1 (optimised). Firefox listing live; unit tests in `tests/`.

## In progress / known problems
- Chrome Web Store submission sent 2026-12-24, in review (can take up to 3 weeks); result not recorded.
- Each store update needs a new version number, `npm run build`, then upload of each zip.
- Ideas left for later: Spotify podcast transcripts; request site access only when needed.

## Next step
Check the Chrome Web Store review result.
