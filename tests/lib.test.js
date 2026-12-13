import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHlsSegments, parseHlsSubtitles, parseJson3, parseVtt } from '../extension/lib/parse.js';
import { buildDocument, downloadPath, firstWords, pickTrack, stripMarkdown, transcriptBody } from '../extension/lib/format.js';

test('VTT: tags, entities and headers', () => {
  const cues = parseVtt('WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500 align:start\n<c>Hello &amp; welcome</c>\n');
  assert.deepEqual(cues, [{ start: 1, end: 2.5, lines: ['Hello & welcome'] }]);
});

test('SRT and seek previews', () => {
  assert.equal(parseVtt('1\r\n00:01:00,000 --> 00:01:01,000\r\nText\r\n')[0].start, 60);
  assert.deepEqual(parseVtt('WEBVTT\n\n00:00.000 --> 00:05.000\nsprite.jpg#xywh=0,0,1,1\n'), []);
});

test('YouTube json3', () => {
  const cues = parseJson3({ events: [{ tStartMs: 2000, dDurationMs: 1000, segs: [{ utf8: 'one ' }, { utf8: 'two' }] }, { tStartMs: 3000, segs: [{ utf8: '\n' }] }] });
  assert.deepEqual(cues, [{ start: 2, end: 3, lines: ['one two'] }]);
});

test('HLS playlists: tracks and segments', () => {
  const master = '#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="English",LANGUAGE="en",URI="/subtitles/1/a.m3u8"\n';
  assert.deepEqual(parseHlsSubtitles(master, 'https://video.example/amplify_video/1/pl/x.m3u8'), [
    { url: 'https://video.example/subtitles/1/a.m3u8', language: 'en', label: 'English' },
  ]);
  assert.deepEqual(parseHlsSegments('#EXTM3U\n#EXTINF:10,\n0.vtt\n', 'https://video.example/s/a.m3u8'), ['https://video.example/s/0.vtt']);
});

test('repeated lines and paragraphs', () => {
  const cues = [
    { start: 0, lines: ['one'] },
    { start: 2, lines: ['one', 'two.'] },
    { start: 40, lines: ['three'] },
    { start: 40, lines: ['three'] },
  ];
  assert.equal(transcriptBody(cues, { format: 'txt', timestamps: true }), '[00:00] one two.\n\n[00:40] three');
});

test('document and safe path', () => {
  const doc = buildDocument({ title: 'A: "b"', url: 'https://e.example' }, 'body', { format: 'md', metadata: true });
  assert.ok(doc.startsWith('---\ntitle: "A: \\"b\\""\n'));
  assert.equal(downloadPath('../../notes/raw', 'a/b: c?', 'md'), 'notes/raw/a b c.md');
  assert.equal(downloadPath('', '...', 'txt'), 'transcript.txt');
});

test('title from the first words of a post', () => {
  assert.equal(firstWords('I put my @OpenAI dot... in a Dot.\n\nLast week'), 'I put my @OpenAI');
});

test('preferred language and plain text', () => {
  const tracks = [{ language: 'de' }, { language: 'en', auto: true }, { language: 'en-US' }];
  assert.equal(pickTrack(tracks, 'it, en').language, 'en-US');
  assert.equal(stripMarkdown('## Title\n\n[link](http://e.example) and **bold**'), 'Title\n\nlink and bold');
});

test('paragraphs break after 30s only at the end of a sentence, always after 60s', () => {
  const cues = [
    { start: 0, lines: ['a'] }, { start: 31, lines: ['b'] }, { start: 35, lines: ['c.'] },
    { start: 40, lines: ['d'] }, { start: 101, lines: ['e'] },
  ];
  assert.deepEqual(transcriptBody(cues, { format: 'txt', timestamps: false }).split('\n\n'), ['a b c.', 'd', 'e']);
});

test('ties keep the first track', () => {
  const tracks = [{ language: 'fr', id: 1 }, { language: 'fr', id: 2 }];
  assert.equal(pickTrack(tracks, 'en').id, 1);
  assert.equal(pickTrack([], 'en'), undefined);
});
