// Finds the videos in a tab with their subtitles, and downloads the cues.
import { api } from './api.js';
import { firstWords } from './format.js';
import { parseHlsSegments, parseHlsSubtitles, parseJson3, parseVtt } from './parse.js';
import { readTextTrack, scanVideos, youtubeCaptions, youtubeInfo } from './page.js';
import { sniffedUrls } from './sniffer.js';

const MEDIA_ID = /\/(?:amplify_video|ext_tw_video|tweet_video)(?:_thumb)?\/(\d+)\//;
const YOUTUBE = /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com)\//;

async function inject(target, func, args = [], world = 'ISOLATED') {
  return api.scripting.executeScript({ target, func, args, world });
}

async function fetchText(url) {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error(`Could not download the subtitles (HTTP ${response.status}).`);
  return response.text();
}

async function hlsTracks(urls) {
  const found = [];
  const playlists = urls.filter((url) => /\.m3u8(\?|#|$)/i.test(url));
  await Promise.all(playlists.map(async (url) => {
    try {
      const tracks = parseHlsSubtitles(await fetchText(url), url);
      found.push(...tracks.map((track) => ({ ...track, kind: 'hls', master: url })));
    } catch {
      // Expired or unreachable playlist.
    }
  }));
  return [...new Map(found.map((track) => [track.url, track])).values()];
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
  const frames = await inject({ tabId: tab.id, allFrames: true }, scanVideos);
  const top = frames.find((frame) => frame.frameId === 0)?.result ?? frames[0].result;
  const sniffed = await sniffedUrls(tab.id);
  const videos = [];

  // YouTube, either as the page itself or embedded in an iframe.
  const youtubeFrames = frames.filter((frame) => YOUTUBE.test(frame.result?.url ?? ''));
  for (const frame of youtubeFrames) {
    const [{ result: info }] = await inject({ tabId: tab.id, frameIds: [frame.frameId] }, youtubeInfo, [], 'MAIN');
    if (!info) continue;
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

  const isYoutube = (url) => YOUTUBE.test(url);
  const inPage = frames.flatMap((frame) => frame.result?.resources ?? []);
  const tabUrls = [...new Set([...inPage, ...sniffed.tab])].filter((url) => !url.includes('/api/timedtext'));
  const workerUrls = sniffed.worker.filter((url) => mediaId(url));
  const used = new Set();

  const elements = frames
    .filter((frame) => frame.result && !isYoutube(frame.result.url))
    .flatMap((frame) => frame.result.videos.map((video) => ({ ...video, frameId: frame.frameId, page: frame.result })));

  // Feeds produce hundreds of playlists: read those of the videos present,
  // plus the latest ones that cannot be attributed.
  const ids = new Set(elements.map((video) => mediaId(video.poster) ?? mediaId(video.src)).filter(Boolean));
  const all = [...workerUrls, ...tabUrls];
  const hls = await hlsTracks([
    ...all.filter((url) => ids.has(mediaId(url))),
    ...all.filter((url) => !mediaId(url) && /\.m3u8(\?|#|$)/i.test(url)).slice(-40),
  ]);

  for (const video of elements) {
    const id = mediaId(video.poster) ?? mediaId(video.src);
    let matched = id ? hls.filter((track) => mediaId(track.master) === id) : [];
    if (id && !matched.length && video.visible > 0) matched = await xPostTracks(video.post?.url, id);
    matched.forEach((track) => used.add(track.url));
    const files = video.files.map((file) => ({ ...file, kind: 'file' }));
    const native = video.textTracks.map((track) => ({
      kind: 'texttrack', language: track.language, label: track.label || track.language || 'Subtitles',
      frameId: video.frameId, videoIndex: video.index, trackIndex: track.i,
    }));
    // One source per video, from the most to the least complete.
    const tracks = matched.length ? matched : files.length ? files : native;
    // Skip thumbnails and empty video elements.
    if (!tracks.length && !video.src && !video.duration) continue;
    videos.push({
      title: firstWords(video.post?.text) || top.title,
      author: video.post?.author || top.author,
      url: video.post?.url || top.url,
      score: (video.playing ? 1e11 : 0) + video.visible,
      mediaId: id,
      onScreen: video.visible > 0,
      tracks,
    });
  }

  // Subtitles seen on the network but not tied to a <video> element (custom players).
  if (!youtubeFrames.length) {
    const loose = hls.filter((track) => !used.has(track.url));
    for (const url of tabUrls.filter((u) => /\.(vtt|srt)(\?|#|$)/i.test(u))) {
      if (videos.some((v) => v.tracks.some((t) => t.url === url))) continue;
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
  const onScreen = videos.filter((video) => video.onScreen).sort((a, b) => b.score - a.score);
  const focus = videos.find((video) => openPost && video.url.endsWith(openPost) && video.onScreen)
    ?? (onScreen.length === 1 || onScreen[0]?.score > 2 * onScreen[1]?.score ? onScreen[0] : undefined);
  if (focus) focus.focus = true;
  return { title: top.title, url: top.url, videos };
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
  const segments = parseHlsSegments(source, track.url);
  const parts = [];
  for (let i = 0; i < segments.length; i += 8) {
    parts.push(...await Promise.all(segments.slice(i, i + 8).map(fetchText)));
  }
  return parts.flatMap(parseVtt);
}
