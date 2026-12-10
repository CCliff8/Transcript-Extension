// Parsers for subtitle formats. No browser dependencies (testable with node).

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

export function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match;
    const hex = code[1].toLowerCase() === 'x';
    const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

function cleanLine(line) {
  return decodeEntities(line.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function toSeconds(stamp) {
  return stamp.replace(',', '.').split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

const TIMING = /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

// WebVTT and SRT.
export function parseVtt(source) {
  const cues = [];
  for (const block of source.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => TIMING.test(line));
    if (at < 0) continue;
    const [, start, end] = lines[at].match(TIMING);
    const text = lines.slice(at + 1).map(cleanLine).filter(Boolean);
    // Seek bar preview files are VTT files that point to images.
    if (!text.length || text.every((line) => /#xywh=|\.(jpe?g|png|webp)(\?|$)/i.test(line))) continue;
    cues.push({ start: toSeconds(start), end: toSeconds(end), lines: text });
  }
  return cues;
}

// YouTube's json3 format.
export function parseJson3(source) {
  const data = typeof source === 'string' ? JSON.parse(source) : source;
  const cues = [];
  for (const event of data.events ?? []) {
    const lines = (event.segs ?? []).map((seg) => seg.utf8 ?? '').join('')
      .split('\n').map(cleanLine).filter(Boolean);
    if (!lines.length) continue;
    const start = (event.tStartMs ?? 0) / 1000;
    cues.push({ start, end: start + (event.dDurationMs ?? 0) / 1000, lines });
  }
  return cues;
}

function attributes(line) {
  const result = {};
  for (const [, key, quoted, plain] of line.matchAll(/([A-Z0-9-]+)=(?:"([^"]*)"|([^,]*))/g)) {
    result[key] = quoted ?? plain;
  }
  return result;
}

// Subtitle tracks declared in an HLS master playlist.
export function parseHlsSubtitles(source, baseUrl) {
  return source.split(/\r?\n/)
    .filter((line) => line.startsWith('#EXT-X-MEDIA:'))
    .map(attributes)
    .filter((attr) => attr.TYPE === 'SUBTITLES' && attr.URI)
    .map((attr) => ({
      url: new URL(attr.URI, baseUrl).href,
      language: attr.LANGUAGE ?? '',
      label: attr.NAME ?? attr.LANGUAGE ?? 'Subtitles',
    }));
}

export function parseHlsSegments(source, baseUrl) {
  return source.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => new URL(line, baseUrl).href);
}
