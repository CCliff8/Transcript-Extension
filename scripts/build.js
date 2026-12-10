// Builds one zip per browser in dist/. Needs the `zip` command.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));

function build(browser, change) {
  const dir = `dist/${browser}`;
  const zip = `transcript-downloader-${manifest.version}-${browser}.zip`;
  rmSync(dir, { recursive: true, force: true });
  rmSync(`dist/${zip}`, { force: true });
  cpSync('extension', dir, { recursive: true });
  const copy = structuredClone(manifest);
  change(copy);
  writeFileSync(`${dir}/manifest.json`, `${JSON.stringify(copy, null, 2)}\n`);
  execFileSync('zip', ['-qrX', `../${zip}`, '.', '-x', '*.DS_Store'], { cwd: dir });
  console.log(`dist/${zip}`);
}

// Each browser warns about the other's keys.
build('firefox', (m) => { delete m.background.service_worker; });
build('chrome', (m) => {
  delete m.background.scripts;
  delete m.browser_specific_settings;
});
