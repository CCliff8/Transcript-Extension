import { api } from './lib/api.js';
import { pickTrack } from './lib/format.js';
import { getSettings } from './lib/settings.js';

const status = document.getElementById('status');
const list = document.getElementById('videos');
const pageButton = document.getElementById('page');

async function send(message) {
  const response = await api.runtime.sendMessage(message);
  if (response.error) throw new Error(response.error);
  return response.value;
}

function setStatus(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('error', isError);
}

async function run(message) {
  const buttons = [...document.querySelectorAll('button')];
  buttons.forEach((button) => { button.disabled = true; });
  setStatus('Preparing the file…');
  try {
    setStatus(`Saved: ${await send(message)}`);
  } catch (error) {
    setStatus(error.message, true);
  }
  buttons.forEach((button) => { button.disabled = false; });
}

function render(videos, tabId, languages) {
  for (const video of videos) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = video.title;
    item.append(title);
    const best = pickTrack(video.tracks, languages);
    if (!best) {
      const note = document.createElement('small');
      note.textContent = 'No subtitles found.';
      item.append(note);
    }
    const row = document.createElement('div');
    row.className = 'row';
    const ordered = best ? [best, ...video.tracks.filter((track) => track !== best)] : [];
    for (const track of ordered) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = track.label + (track.auto && !/auto/i.test(track.label) ? ' (auto)' : '');
      button.className = track === best ? 'primary' : '';
      button.addEventListener('click', () => run({ action: 'transcript', tabId, video, track }));
      row.append(button);
    }
    item.append(row);
    list.append(item);
  }
}

async function start() {
  document.getElementById('version').textContent = `v${api.runtime.getManifest().version}`;
  const [[tab], settings] = await Promise.all([
    api.tabs.query({ active: true, currentWindow: true }),
    getSettings(),
  ]);
  const languages = settings.languages || navigator.languages.join();
  pageButton.addEventListener('click', () => run({ action: 'page', tabId: tab.id }));
  try {
    const { videos, url } = await send({ action: 'scan', tab });
    // Show only the video being watched. If unclear, those on screen;
    // if none is on screen, those with subtitles.
    const focus = videos.find((video) => video.focus);
    const onScreen = videos.filter((video) => video.onScreen);
    const shown = focus ? [focus]
      : onScreen.length ? onScreen : videos.filter((video) => video.tracks.length);
    render(shown, tab.id, languages);
    const only = shown.length === 1 ? shown[0] : undefined;
    // The text of a whole feed is useless to anyone: hide the button there.
    const isFeed = /^https:\/\/(x|twitter)\.com\/(?![^?#]*\/status\/)/.test(url);
    pageButton.hidden = isFeed;
    if (settings.autoDownload && only?.tracks.length) {
      await run({ action: 'transcript', tabId: tab.id, video: only, track: pickTrack(only.tracks, languages) });
    } else if (settings.autoDownload && !videos.length && !isFeed) {
      await run({ action: 'page', tabId: tab.id });
    } else if (shown.some((video) => video.tracks.length)) {
      setStatus('Choose what to download.');
    } else {
      setStatus('No subtitles. Play the video (or reload the page) and try again.');
    }
  } catch (error) {
    setStatus(`Cannot read this page: ${error.message}`, true);
  }
}

document.getElementById('options').addEventListener('click', () => api.runtime.openOptionsPage());
start();
