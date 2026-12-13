import { api } from './lib/api.js';
import { DEFAULTS, getSettings } from './lib/settings.js';

const form = document.getElementById('settings');
const names = Object.keys(DEFAULTS);
const property = (field) => (field.type === 'checkbox' ? 'checked' : 'value');

const settings = await getSettings();
for (const name of names) {
  const field = form.elements[name];
  field[property(field)] = settings[name];
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', async () => {
  const values = Object.fromEntries(names.map((name) => [name, form.elements[name][property(form.elements[name])]]));
  await api.storage.local.set(values);
  document.getElementById('status').textContent = 'Saved.';
});
