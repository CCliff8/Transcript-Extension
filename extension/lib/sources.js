// Finds the videos in a tab with their subtitles, and downloads the cues.
import { api } from './api.js';
import { firstWords } from './format.js';
import { parseHlsSegments, parseHlsSubtitles, parseJson3, parseVtt } from './parse.js';
import { readTextTrack, scanVideos, youtubeCaptions, youtubeInfo } from './page.js';
import { sniffedUrls } from './sniffer.js';

const MEDIA_ID = /\/(?:amplify_video|ext_tw_video|tweet_video)(?:_thumb)?\/(\d+)\//;
const YOUTUBE = /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com)\//;
const PLAYLIST = /\.m3u8(\?|#|$)/i;
const SUBTITLE_FILE = /\.(vtt|srt)(\?|#|$)/i;

async function inject(target, func, args = [], world = 'ISOLATED') {
  return api.scripting.executeScript({ target, func, args, world });
}

async function fetchText(url) {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error(`Could not download the subtitles (HTTP ${response.status}).`);
  return response.text();
}

// Like Promise.all(items.map(task)), with at most `limit` tasks running at once.
async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function hlsTracks(urls) {
  const playlists = [...new Set(urls.filter((url) => PLAYLIST.test(url)))];
  const found = await Promise.all(playlists.map(async (url) => {
    try {
      return parseHlsSubtitles(await fetchText(url), url).map((track) => ({ ...track, kind: 'hls', master: url }));
    } catch {
      return []; // Expired or unreachable playlist.
    }
  }));
  return [...new Map(found.flat().map((track) => [track.url, track])).values()];
}

const mediaId = (url) => url?.match(MEDIA_ID)?.[1];

// If an X video's playlist was never seen (cache, extension just loaded), ask the
// service X uses to show posts embedded on other sites.
async function xPostTracks(postUrl, id) {
  const post = postUrl?.match(/\/status\/(\d+)/)?.[1];
  if (!post) return [];
  const token = ((Number(post) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
  try {
    const response = await fetch(
      `https://cdn.syndication.twimg.com/tweet-result?id=${post}&lang=en&token=${token}`,
      { credentials: 'omit' },
    );
    const data = await response.json();
    const urls = [data, data.quoted_tweet]
      .flatMap((tweet) => tweet?.mediaDetails ?? [])
      .flatMap((media) => media.video_info?.variants ?? [])
      .map((variant) => variant.url)
      .filter((url) => mediaId(url) === id);
    return await hlsTracks(urls);
  } catch {
    return [];
  }
}

export async function findVideos(tab) {
  const [frames, sniffed] = await Promise.all([
    inject({ tabId: tab.id, allFrames: true }, scanVideos),
    sniffedUrls(tab.id),
  ]);
  const top = frames.find((frame) => frame.frameId === 0)?.result ?? frames[0].result;
  const videos = [];

  // YouTube, either as the page itself or embedded in an iframe.
  const youtubeFrames = frames.filter((frame) => YOUTUBE.test(frame.result?.url ?? ''));
  const youtube = await Promise.all(youtubeFrames.map(async (frame) => {
    const [{ result: info }] = await inject({ tabId: tab.id, frameIds: [frame.frameId] }, youtubeInfo, [], 'MAIN');
    return info && { info, frame };
  }));
  for (const { info, frame } of youtube.filter(Boolean)) {
    videos.push({
      title: info.title,
      author: info.author,
      url: `https://www.youtube.com/watch?v=${info.videoId}`,
      score: 1e12,
      onScreen: true,
      tracks: info.tracks.map((track) => ({
        ...track, kind: 'youtube', frameId: frame.frameId, videoId: info.videoId,
      })),
    });
  }

  const inPage = frames.flatMap((frame) => frame.result?.resources ?? []);
  const tabUrls = [...new Set([...inPage, ...sniffed.tab])].filter((url) => !url.includes('/api/timedtext'));
  const workerUrls = sniffed.worker.filter((url) => mediaId(url));
  const used = new Set();

  const elements = frames
    .filter((frame) => frame.result && !YOUTUBE.test(frame.result.url))
    .flatMap((frame) => frame.result.videos.map((video) => ({
      ...video, frameId: frame.frameId, id: mediaId(video.poster) ?? mediaId(video.src),
    })));

  // Feeds produce hundreds of playlists: read those of the videos present,
  // plus the latest ones that cannot be attributed.
  const ids = new Set(elements.map((video) => video.id).filter(Boolean));
  const all = [...workerUrls, ...tabUrls].map((url) => ({ url, id: mediaId(url) }));
  const hls = await hlsTracks([
    ...all.filter(({ id }) => ids.has(id)).map(({ url }) => url),
    ...all.filter(({ id, url }) => !id && PLAYLIST.test(url)).map(({ url }) => url).slice(-40),
  ]);

  // Subtitles of each video; visible X videos whose playlist was never seen
  // are looked up in parallel.
  const matches = await Promise.all(elements.map(async ({ id, visible, post }) => {
    if (!id) return [];
    const matched = hls.filter((track) => mediaId(track.master) === id);
    return matched.length || visible <= 0 ? matched : xPostTracks(post?.url, id);
  }));

  elements.forEach((video, n) => {
    const { id } = video;
    const matched = matches[n];
    matched.forEach((track) => used.add(track.url));
    const files = video.files.map((file) => ({ ...file, kind: 'file' }));
    const native = video.textTracks.map((track) => ({
      kind: 'texttrack', language: track.language, label: track.label || track.language || 'Subtitles',
      frameId: video.frameId, videoIndex: video.index, trackIndex: track.i,
    }));
    // One source per video, from the most to the least complete.
    const tracks = matched.length ? matched : files.length ? files : native;
    // Skip thumbnails and empty video elements.
    if (!tracks.length && !video.src && !video.duration) return;
    videos.push({
      title: firstWords(video.post?.text) || top.title,
      author: video.post?.author || top.author,
      url: video.post?.url || top.url,
      score: (video.playing ? 1e11 : 0) + video.visible,
      mediaId: id,
      onScreen: video.visible > 0,
      tracks,
    });
  });

  // Subtitles seen on the network but not tied to a <video> element (custom players).
  if (!youtubeFrames.length) {
    const loose = hls.filter((track) => !used.has(track.url));
    const assigned = new Set(videos.flatMap((v) => v.tracks.map((t) => t.url)));
    for (const url of tabUrls.filter((u) => SUBTITLE_FILE.test(u))) {
      if (assigned.has(url)) continue;
      loose.push({ kind: 'file', url, language: '', label: decodeURIComponent(new URL(url).pathname.split('/').pop()) });
    }
    // On X, never assign another video's subtitles by guesswork.
    const orphans = loose.filter((track) => !mediaId(track.master));
    const empty = videos.filter((v) => !v.tracks.length);
    if (orphans.length && videos.length === 1 && empty.length === 1) {
      empty[0].tracks = orphans;
    } else if (orphans.length && !videos.some((v) => v.tracks.length)) {
      videos.push({ title: top.title, author: top.author, url: top.url, score: 0, onScreen: false, tracks: orphans });
    }
  }

  videos.sort((a, b) => b.score - a.score);

  // The video "being watched": the one of the open post, the only one on screen,
  // or the one taking at least twice the space of the others.
  const openPost = top.url.match(/\/status\/\d+/)?.[0];
  const onScreen = videos.filter((video) => video.onScreen); // Already sorted by score.
  const focus = videos.find((video) => openPost && video.url.endsWith(openPost) && video.onScreen)
    ?? (onScreen.length === 1 || onScreen[0]?.score > 2 * onScreen[1]?.score ? onScreen[0] : undefined);
  if (focus) focus.focus = true;
  return { url: top.url, videos };
}

export async function loadCues(tabId, track) {
  if (track.kind === 'youtube') {
    const { tab, worker } = await sniffedUrls(tabId);
    const known = [...tab, ...worker].filter((url) => url.includes('/api/timedtext'));
    const [{ result }] = await inject(
      { tabId, frameIds: [track.frameId] }, youtubeCaptions, [track, track.videoId, known], 'MAIN',
    );
    if (result === 'ad') throw new Error('An ad is playing: try again when it ends.');
    if (!result) throw new Error('YouTube returned no captions. Turn on CC on the video and try again.');
    return parseJson3(result);
  }
  if (track.kind === 'texttrack') {
    const [{ result }] = await inject(
      { tabId, frameIds: [track.frameId] }, readTextTrack, [track.videoIndex, track.trackIndex],
    );
    return result ?? [];
  }
  const source = await fetchText(track.url);
  if (!source.trimStart().startsWith('#EXTM3U')) return parseVtt(source);
  const parts = await mapLimit(parseHlsSegments(source, track.url), 8, fetchText);
  return parts.flatMap(parseVtt);
}
