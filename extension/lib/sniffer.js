// Remembers, per tab, the subtitle and playlist URLs requested by the page.
import { api } from './api.js';

const INTERESTING = /\.(m3u8|vtt|srt)(\?|#|$)|\/api\/timedtext\?/i;
const LIMIT = 600;
const keyFor = (tabId) => `tab:${tabId}`;
let queue = Promise.resolve();

function update(key, change) {
  queue = queue.then(async () => {
    const current = (await api.storage.session.get(key))[key] ?? [];
    await api.storage.session.set({ [key]: change(current) });
  }).catch(console.error);
}

export function startSniffer() {
  api.webRequest.onBeforeRequest.addListener((details) => {
    // Do not record the extension's own requests.
    const origin = details.originUrl ?? details.initiator ?? '';
    if (origin.startsWith(api.runtime.getURL('').slice(0, -1))) return;
    if (details.type === 'main_frame') {
      update(keyFor(details.tabId), () => []);
    } else if (INTERESTING.test(details.url)) {
      // tabId -1: requests made by the page's service worker.
      update(keyFor(details.tabId), (urls) => [...urls.filter((u) => u !== details.url), details.url].slice(-LIMIT));
    }
  }, { urls: ['<all_urls>'] });

  api.tabs.onRemoved.addListener((tabId) => api.storage.session.remove(keyFor(tabId)));
}

export async function sniffedUrls(tabId) {
  await queue;
  const stored = await api.storage.session.get([keyFor(tabId), keyFor(-1)]);
  return { tab: stored[keyFor(tabId)] ?? [], worker: stored[keyFor(-1)] ?? [] };
}
