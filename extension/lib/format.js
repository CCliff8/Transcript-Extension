// From cues (or page text) to the final file.

const PARAGRAPH_SECONDS = 30;
const PARAGRAPH_MAX_SECONDS = 60;
const SENTENCE_END = /[.!?…]["'»”)]?$/;

export function timestamp(seconds) {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor(total / 60) % 60).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Merges cues into paragraphs, dropping the repeated lines of "rolling" captions.
export function toParagraphs(cues) {
  const paragraphs = [];
  let current = null;
  let previous = [];
  const seen = new Set();
  for (const cue of [...cues].sort((a, b) => a.start - b.start)) {
    // HLS segments may repeat the same cue at their boundary.
    const key = `${cue.start}|${cue.lines.join('\n')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const fresh = cue.lines.filter((line) => !previous.includes(line));
    previous = cue.lines;
    if (!fresh.length) continue;
    const elapsed = current ? cue.start - current.start : 0;
    // The paragraph ends with its last line: test that, not the whole text.
    const sentenceEnded = current && SENTENCE_END.test(current.parts.at(-1));
    if (!current || (elapsed >= PARAGRAPH_SECONDS && sentenceEnded) || elapsed >= PARAGRAPH_MAX_SECONDS) {
      current = { start: cue.start, parts: [] };
      paragraphs.push(current);
    }
    current.parts.push(...fresh);
  }
  return paragraphs.map(({ start, parts }) => ({ start, text: parts.join(' ') }));
}

export function transcriptBody(cues, { format, timestamps }) {
  return toParagraphs(cues).map(({ start, text }) => {
    if (!timestamps) return text;
    const stamp = `[${timestamp(start)}]`;
    return format === 'md' ? `**${stamp}** ${text}` : `${stamp} ${text}`;
  }).join('\n\n');
}

export function stripMarkdown(markdown) {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^```.*$/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(?<![\w\\])[*_](\S(?:.*?\S)?)[*_](?!\w)/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildDocument(meta, body, { format, metadata }) {
  const title = meta.title || 'Untitled';
  const fields = [
    ['title', title],
    ['url', meta.url],
    ['author', meta.author],
    ['type', meta.type],
    ['language', meta.language],
    ['saved', meta.saved],
  ].filter(([, value]) => value);
  if (format === 'md') {
    const front = metadata
      ? `---\n${fields.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n\n`
      : '';
    return `${front}# ${title}\n\n${body}\n`;
  }
  const header = metadata ? `${fields.map(([key, value]) => `${key}: ${value}`).join('\n')}\n\n` : `${title}\n\n`;
  return `${header}${body}\n`;
}

export function firstWords(text, count = 4) {
  return (text ?? '').trim().split(/\s+/).slice(0, count).join(' ');
}

export function safeName(name, fallback = 'transcript') {
  const clean = (name ?? '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|#^[\]\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(clean).slice(0, 100).join('').replace(/^[. ]+|[. ]+$/g, '') || fallback;
}

// The path is always relative to the Downloads folder: no "..", no absolute paths.
export function downloadPath(folder, title, format) {
  const parts = (folder ?? '').split(/[\\/]+/).map((part) => safeName(part, '')).filter(Boolean);
  return [...parts, `${safeName(title)}.${format}`].join('/');
}

export function pickTrack(tracks, preferred) {
  const wanted = (preferred ?? '').toLowerCase().split(/[,\s]+/).filter(Boolean)
    .map((code) => code.split('-')[0]);
  const rank = (track) => {
    const at = wanted.indexOf((track.language ?? '').toLowerCase().split('-')[0]);
    // Preferred language first, then hand-written captions over automatic ones.
    return (at < 0 ? wanted.length : at) * 2 + (track.auto ? 1 : 0);
  };
  // The first track with the lowest rank (what a stable sort would put first).
  let best;
  let bestRank = Infinity;
  for (const track of tracks) {
    const value = rank(track);
    if (value < bestRank) [best, bestRank] = [track, value];
  }
  return best;
}
