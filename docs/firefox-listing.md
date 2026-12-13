# addons.mozilla.org listing

Text to paste in the submission form.

**Name:** Transcript Downloader

**Summary (max 250 characters):**
Save a video's transcript (from its subtitles) or an article's text as a Markdown or plain text file, in one click. Works with YouTube, X and HTML5 video. No account, no data collection.

**Description:**
One click turns what you are watching or reading into a clean file for your notes.

- Video transcripts built from the subtitles the site already provides: YouTube, X, HTML5 players and HLS streams.
- Article and web page text, without menus and ads.
- Markdown or plain text, with title, URL, author and date.
- Optional timestamps and preferred subtitle languages.

Everything happens in your browser. Videos without subtitles are not supported.

**Categories:** Download Management; Photos, Music & Videos

**License:** MIT

**Homepage:** https://github.com/CCliff8/Transcript-Extension

**Privacy policy:** contents of PRIVACY.md

**Notes to reviewer:**
No minification, bundling or code generation. The package script (`scripts/build.js`) only removes the Chrome-only `background.service_worker` key from manifest.json and zips the files. `vendor/Readability.js` is @mozilla/readability 0.6.0 and `vendor/turndown.js` is turndown 7.2.5, both unmodified from npm.
Host access to all sites is needed because subtitles can be on any site and are usually served from another domain. `webRequest` is used only to remember subtitle and playlist URLs; no request is blocked or modified.
On x.com, when a playlist was not observed, the post ID is sent without cookies to cdn.syndication.twimg.com (X's embed service) to find it.
To test: open a YouTube video with captions and click the toolbar button.
