import { api } from './lib/api.js';
import { buildDocument, downloadPath, firstWords, stripMarkdown, transcriptBody } from './lib/format.js';
import { extractArticle } from './lib/page.js';
import { getSettings } from './lib/settings.js';
import { startSniffer } from './lib/sniffer.js';
import { findVideos, loadCues } from './lib/sources.js';

startSniffer();

async function save(meta, body, settings) {
  const text = buildDocument(
    { ...meta, saved: new Date().toLocaleDateString('sv-SE') }, body, settings,
  );
  const type = settings.format === 'md' ? 'text/markdown' : 'text/plain';
  // Firefox rejects data: URLs, Chrome's service worker has no createObjectURL.
  const url = URL.createObjectURL
    ? URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
    : `data:${type};charset=utf-8,${encodeURIComponent(text)}`;
  const filename = downloadPath(settings.folder, meta.title, settings.format);
  await api.downloads.download({
    url, filename, saveAs: settings.askWhereToSave, conflictAction: 'uniquify',
  });
  if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  return filename;
}

async function saveTranscript({ tabId, video, track }) {
  const [settings, cues] = await Promise.all([getSettings(), loadCues(tabId, track)]);
  const body = transcriptBody(cues, settings);
  if (!body) throw new Error('The subtitle track is empty.');
  const meta = {
    title: video.title, author: video.author, url: video.url, type: 'video', language: track.language,
  };
  return save(meta, body, settings);
}

async function savePage({ tabId }) {
  const [settings, [{ result }]] = await Promise.all([
    getSettings(),
    api.scripting.executeScript({ target: { tabId }, files: ['vendor/Readability.js', 'vendor/turndown.js'] })
      .then(() => api.scripting.executeScript({ target: { tabId }, func: extractArticle })),
  ]);
  const body = settings.format === 'md' ? result.markdown : stripMarkdown(result.markdown);
  // On X posts the page title says nothing: use the first words of the post.
  if (result.postText) result.title = firstWords(result.postText);
  if (!body) throw new Error('No text found on this page.');
  return save({ ...result, type: 'web' }, body, settings);
}

const handlers = {
  scan: ({ tab }) => findVideos(tab),
  transcript: saveTranscript,
  page: savePage,
};

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = handlers[message.action];
  if (!handler || sender.id !== api.runtime.id) return false;
  handler(message).then(
    (value) => sendResponse({ value }),
    (error) => sendResponse({ error: error.message }),
  );
  return true;
});
