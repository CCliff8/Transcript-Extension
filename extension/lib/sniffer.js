// Remembers, per tab, the subtitle and playlist URLs requested by the page.
import { api } from './api.js';

const INTERESTING = /\.(m3u8|vtt|srt)(\?|#|$)|\/api\/timedtext\?/i;
const LIMIT = 600;
const OWN_ORIGIN = api.runtime.getURL('').slice(0, -1);
const keyFor = (tabId) => `tab:${tabId}`;

// Changes are batched: a feed can request hundreds of playlists in a burst,
// and each batch costs one storage read and one write instead of one per request.
const pending = new Map();
let queue = Promise.resolve();

function flush() {
  const batch = new Map(pending);
  pending.clear();
  return (async () => {
    const keys = [...batch.keys()];
    const stored = await api.storage.session.get(keys);
    const values = {};
    for (const key of keys) {
      values[key] = batch.get(key).reduce((urls, change) => change(urls), stored[key] ?? []);
    }
    await api.storage.session.set(values);
  })().catch(console.error);
}

function update(key, change) {
  if (!pending.size) queue = queue.then(flush);
  if (!pending.has(key)) pending.set(key, []);
  pending.get(key).push(change);
}

export function startSniffer() {
  api.webRequest.onBeforeRequest.addListener((details) => {
    const isPage = details.type === 'main_frame';
    if (!isPage && !INTERESTING.test(details.url)) return;
    // Do not record the extension's own requests.
    if ((details.originUrl ?? details.initiator ?? '').startsWith(OWN_ORIGIN)) return;
    // tabId -1: requests made by the page's service worker.
    const { url } = details;
    update(keyFor(details.tabId), isPage
      ? () => []
      : (urls) => [...urls.filter((u) => u !== url), url].slice(-LIMIT));
  }, { urls: ['<all_urls>'] });

  api.tabs.onRemoved.addListener((tabId) => api.storage.session.remove(keyFor(tabId)));
}

export async function sniffedUrls(tabId) {
  await queue;
  const stored = await api.storage.session.get([keyFor(tabId), keyFor(-1)]);
  return { tab: stored[keyFor(tabId)] ?? [], worker: stored[keyFor(-1)] ?? [] };
}
