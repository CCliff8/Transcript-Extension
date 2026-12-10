import { api } from './lib/api.js';
import { DEFAULTS, getSettings } from './lib/settings.js';

const form = document.getElementById('settings');

const settings = await getSettings();
for (const name of Object.keys(DEFAULTS)) {
  const field = form.elements[name];
  field[field.type === 'checkbox' ? 'checked' : 'value'] = settings[name];
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', async () => {
  const values = Object.fromEntries(Object.keys(DEFAULTS).map((name) => {
    const field = form.elements[name];
    return [name, field.type === 'checkbox' ? field.checked : field.value];
  }));
  await api.storage.local.set(values);
  document.getElementById('status').textContent = 'Saved.';
});
