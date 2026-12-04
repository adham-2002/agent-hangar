#!/usr/bin/env node
// Builds the Windows offline installer: the NSIS setup with the full WebView2
// runtime inside (~300 MB), for machines with no internet and no WebView2.
//
//   npm run tauri:build:offline
//
// The regular installer (`npm run tauri build`) embeds only the small
// WebView2 bootstrapper, so it and every auto-update stay ~12 MB. This variant
// makes no updater artifacts and is saved as `<name>_x64-offline-setup.exe`,
// so it can never be mistaken for (or overwrite) the regular installer.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

if (process.platform !== 'win32') {
  console.error('The offline installer is Windows-only.');
  process.exit(1);
}

const root = process.cwd();
const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const startedAt = Date.now();

// One command string: on Windows `npx` is a .cmd, which needs a shell.
const extra = process.argv.slice(2).join(' ');
const result = spawnSync(
  `npx tauri build --config src-tauri/tauri.offline.conf.json ${extra}`.trim(),
  { stdio: 'inherit', shell: true },
);
if (result.status !== 0) process.exit(result.status ?? 1);

const built = fs
  .readdirSync(nsisDir)
  .filter((name) => name.endsWith('-setup.exe') && !name.endsWith('-offline-setup.exe'))
  .map((name) => path.join(nsisDir, name))
  .filter((file) => fs.statSync(file).mtimeMs >= startedAt);
if (built.length !== 1) {
  console.error(`Expected one freshly built NSIS installer in ${nsisDir}, found ${built.length}.`);
  process.exit(1);
}

const offline = built[0].replace(/-setup\.exe$/, '-offline-setup.exe');
fs.renameSync(built[0], offline);
const mb = (fs.statSync(offline).size / 1024 / 1024).toFixed(1);
console.log(`Offline installer: ${offline} (${mb} MiB)`);
console.log('Run `npm run tauri build` again before shipping the regular installer.');
