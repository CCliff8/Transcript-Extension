# Transcript Downloader

A browser extension for Firefox, Zen and Chromium browsers. One click saves, as `.md` or `.txt`:

- the transcript of a video, **built from its subtitles** (YouTube, X, HTML5 players and HLS streams);
- the text of an article or web page.

No server, no API key, no account, no data collection.

<img src="docs/popup.png" alt="The extension popup offering the subtitle languages of a video" width="340">

## Install

The extension is not in the browser stores yet. Clone or download this repository, then:

**Chrome, Edge, Brave**

1. Open `chrome://extensions` and turn on *Developer mode*.
2. Click *Load unpacked* and choose the `extension/` folder.

**Firefox, Zen** (version 140 or later; temporary, removed when the browser closes)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click *Load Temporary Add-on* and choose `extension/manifest.json`.

## Use

Open a page and click the icon.

- **A video with subtitles:** the transcript downloads straight away. If it is unclear which video you mean, or you want another language, pick it in the popup.
- **A page without video:** its readable text is saved.

Files go to `Downloads/Transcript`. Each one starts with the title, URL, author, language and date, which is handy for note apps and knowledge bases.

In the settings you can change the format, the subfolder, the preferred subtitle languages, timestamps and metadata, or have the browser ask where to save each time.

## Limits

- Videos without subtitles are not supported: there is no speech recognition.
- Captions are saved as the site provides them, including automatic transcription mistakes.
- On YouTube, wait for ads to finish. Site changes may require updates.
- Extensions can only write inside the Downloads folder; use "Ask where to save each time" for other places.

## Permissions

| Permission | Why |
|---|---|
| Access to all websites | Videos and subtitles can be on any site, often served from a second domain. |
| `webRequest` | Notes the addresses of subtitle files and playlists. Nothing is blocked or changed. |
| `scripting`, `activeTab` | Reads the page when you click the icon. |
| `downloads` | Saves the file. |
| `storage` | Keeps your settings. |

See the [privacy policy](PRIVACY.md).

## Development

No dependencies and no build step to run it: load `extension/` directly.

```sh
npm test         # unit tests (Node 20+)
npm run build    # zips for Firefox and Chrome in dist/
```

Bundled in `extension/vendor/`, unmodified from npm:
[@mozilla/readability](https://github.com/mozilla/readability) 0.6.0 (Apache-2.0) and
[turndown](https://github.com/mixmark-io/turndown) 7.2.5 (MIT).

## License

[MIT](LICENSE)
