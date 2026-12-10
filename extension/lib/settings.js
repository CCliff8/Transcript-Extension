import { api } from './api.js';

export const DEFAULTS = {
  format: 'md',
  folder: 'Transcript',
  askWhereToSave: false,
  timestamps: true,
  metadata: true,
  autoDownload: true,
  languages: '',
};

export async function getSettings() {
  return { ...DEFAULTS, ...(await api.storage.local.get(Object.keys(DEFAULTS))) };
}
