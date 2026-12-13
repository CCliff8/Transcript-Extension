// Functions injected into the page with scripting.executeScript:
// they must be self-contained (no imports, no outer variables).

export function scanVideos() {
  const meta = (selector) => document.querySelector(selector)?.content?.trim() ?? '';
  const isX = /(^|\.)(x|twitter)\.com$/.test(location.hostname);
  // On X the text, author and link live in the article that wraps the video.
  // Read once per article: innerText forces a layout.
  const posts = new Map();
  const postOf = (article) => {
    if (!posts.has(article)) {
      const permalink = [...article.querySelectorAll('a[href*="/status/"]')]
        .map((link) => link.href.match(/^.*?\/status\/\d+/)?.[0]).find(Boolean);
      const lines = article.innerText.split('\n').map((line) => line.trim()).filter(Boolean);
      const handle = lines.findIndex((line) => /^@\w+$/.test(line));
      posts.set(article, {
        text: article.querySelector('div[lang], [data-testid="tweetText"]')?.innerText ?? '',
        author: handle > 0 ? `${lines[handle - 1]} ${lines[handle]}` : '',
        url: permalink ?? '',
      });
    }
    return posts.get(article);
  };
  const videos = [...document.querySelectorAll('video')].map((video, index) => {
    video.dataset.transcriptIndex = index;
    const rect = video.getBoundingClientRect();
    const visibleWidth = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
    const visibleHeight = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
    const article = isX ? video.closest('article') : null;
    const post = article && postOf(article);
    return {
      index,
      poster: video.poster || '',
      src: video.currentSrc || '',
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      visible: visibleWidth * visibleHeight,
      playing: !video.paused,
      post,
      textTracks: [...video.textTracks]
        .map((track, i) => ({ i, kind: track.kind, label: track.label, language: track.language }))
        .filter((track) => track.kind === 'subtitles' || track.kind === 'captions'),
      files: [...video.querySelectorAll('track[src]')]
        .filter((track) => !track.kind || track.kind === 'subtitles' || track.kind === 'captions')
        .map((track) => ({ url: track.src, label: track.label, language: track.srclang })),
    };
  });
  return {
    videos,
    title: meta('meta[property="og:title"]') || document.title,
    author: meta('meta[name="author"]'),
    url: location.href,
    // Requests the page already made: useful if the extension was loaded afterwards.
    resources: performance.getEntriesByType('resource').map((entry) => entry.name)
      .filter((name) => /\.(m3u8|vtt|srt)(\?|#|$)/i.test(name)),
  };
}

export async function readTextTrack(videoIndex, trackIndex) {
  const video = document.querySelector(`video[data-transcript-index="${videoIndex}"]`);
  const track = video?.textTracks[trackIndex];
  if (!track) return [];
  const mode = track.mode;
  if (mode === 'disabled') track.mode = 'hidden';
  for (let i = 0; i < 20 && !track.cues?.length; i++) await new Promise((r) => setTimeout(r, 200));
  const cues = [...(track.cues ?? [])].map((cue) => ({
    start: cue.startTime,
    end: cue.endTime,
    lines: String(cue.text ?? '').replace(/<[^>]*>/g, '').split('\n').map((l) => l.trim()).filter(Boolean),
  }));
  track.mode = mode;
  return cues;
}

// Runs in the MAIN world of youtube.com: reads the player.
export function youtubeInfo() {
  const player = document.querySelector('#movie_player, .html5-video-player');
  const response = player?.getPlayerResponse?.();
  const details = response?.videoDetails;
  if (!details) return null;
  const tracks = response.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  return {
    videoId: details.videoId,
    title: details.title,
    author: details.author,
    tracks: tracks.map((track) => ({
      url: track.baseUrl,
      language: track.languageCode,
      auto: track.kind === 'asr',
      label: track.name?.simpleText ?? track.name?.runs?.map((r) => r.text).join('') ?? track.languageCode,
    })),
  };
}

// MAIN world of youtube.com. Downloads a track; if YouTube requires the "pot" token,
// takes it from the request the player itself makes when captions are turned on.
export async function youtubeCaptions(track, videoId, knownUrls) {
  const load = async (pot) => {
    const url = new URL(track.url, location.origin);
    url.searchParams.set('fmt', 'json3');
    if (pot) {
      url.searchParams.set('pot', pot);
      url.searchParams.set('potc', '1');
      url.searchParams.set('c', 'WEB');
    }
    const response = await fetch(url, { credentials: 'include' });
    const text = response.ok ? await response.text() : '';
    return text.includes('"events"') ? text : '';
  };
  const potOf = (urls) => urls
    .map((u) => new URL(u, location.origin))
    .find((u) => u.pathname === '/api/timedtext' && u.searchParams.get('v') === videoId && u.searchParams.get('pot'))
    ?.searchParams.get('pot');

  let text = await load();
  if (text) return text;

  let pot = potOf([...knownUrls, ...performance.getEntriesByType('resource').map((e) => e.name)
    .filter((name) => name.includes('/api/timedtext'))]);
  if (!pot) {
    const player = document.querySelector('#movie_player, .html5-video-player');
    // During an ad the player does not request the video's captions.
    if (player?.classList.contains('ad-showing')) return 'ad';
    const button = player?.querySelector('.ytp-subtitles-button');
    const wasOn = button?.getAttribute('aria-pressed') === 'true';
    const seen = [];
    const observer = new PerformanceObserver((list) => seen.push(...list.getEntries().map((e) => e.name)));
    observer.observe({ type: 'resource' });
    // A video that never started requests no captions: play it briefly, muted.
    const idle = [-1, 5].includes(player?.getPlayerState?.());
    const muted = player?.isMuted?.();
    if (idle) {
      player.mute();
      player.playVideo();
    }
    player?.loadModule?.('captions');
    player?.setOption?.('captions', 'track', {});
    player?.setOption?.('captions', 'track', { languageCode: track.language });
    if (!wasOn) button?.click();
    for (let i = 0; i < 40 && !(pot = potOf(seen.filter((n) => n.includes('/api/timedtext')))); i++) {
      await new Promise((r) => setTimeout(r, 200));
    }
    observer.disconnect();
    if (idle) {
      player.pauseVideo();
      if (!muted) player.unMute();
    }
    if (!wasOn && button?.getAttribute('aria-pressed') === 'true') button.click();
  }
  return pot ? load(pot) : '';
}

// Needs vendor/Readability.js and vendor/turndown.js to be injected first.
export function extractArticle() {
  let article = null;
  try {
    article = new Readability(document.cloneNode(true)).parse();
  } catch {
    // Readability cannot parse this page: fall back to the visible text.
  }
  let markdown = '';
  if (article?.content) {
    const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
    turndown.remove(['script', 'style', 'noscript']);
    markdown = turndown.turndown(article.content);
  }
  const isX = /(^|\.)(x|twitter)\.com$/.test(location.hostname);
  return {
    postText: isX ? document.querySelector('article div[lang]')?.innerText ?? '' : '',
    title: article?.title || document.title,
    author: article?.byline || '',
    url: location.href,
    markdown: markdown.trim() || document.body.innerText.trim(),
  };
}
