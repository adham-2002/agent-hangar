#!/usr/bin/env node
// Decides whether a draft release may be published. The release workflow runs
// this before `publish-release`; any problem exits 1, which fails the job, and
// the publish job (which `needs` this one) is then skipped.
//
//   node scripts/verify-updater-assets.mjs --repo OWNER/REPO --tag vX.Y.Z   (GITHUB_TOKEN in the environment)
//   node scripts/verify-updater-assets.mjs --release-json release.json [--latest-json latest.json]
//
// What it requires of the release:
// - a `latest.json` asset that parses;
// - for every shipped updater platform, an entry with a signature and a url;
// - the installer that url names is on the release, and so is its `.sig` file;
// - the CLI binary asset for every shipped platform.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Platforms the updater serves. macOS is not built (see docs/RELEASE.md). */
export const EXPECTED_PLATFORMS = ['windows-x86_64', 'linux-x86_64', 'linux-aarch64'];

export const EXPECTED_CLI_ASSETS = [
  'agent-hangar-cli-Windows-x64.exe',
  'agent-hangar-cli-Linux-x64',
  'agent-hangar-cli-Linux-arm64',
];

/**
 * @param {{ assetNames: string[], latest: unknown }} input `latest` is the parsed
 *   latest.json, or null when it is not on the release or could not be read.
 * @returns {string[]} what is wrong; empty means the release may be published.
 */
export function checkUpdaterAssets({ assetNames, latest }) {
  const problems = [];
  const names = new Set(assetNames);

  if (!names.has('latest.json')) {
    problems.push('Missing updater metadata asset: latest.json');
  } else if (latest === null || typeof latest !== 'object') {
    problems.push('latest.json is on the release but could not be read as JSON');
  }

  for (const asset of EXPECTED_CLI_ASSETS) {
    if (!names.has(asset)) problems.push(`Missing CLI release asset: ${asset}`);
  }

  if (latest !== null && typeof latest === 'object') {
    const platforms = latest.platforms ?? {};
    for (const platform of EXPECTED_PLATFORMS) {
      const entry = platforms[platform];
      if (!entry || !entry.url || !entry.signature) {
        problems.push(`latest.json is missing a signed updater entry for ${platform}`);
        continue;
      }
      let installer;
      try {
        installer = decodeURIComponent(new URL(entry.url).pathname.split('/').pop() ?? '');
      } catch {
        problems.push(`latest.json has an unreadable url for ${platform}: ${entry.url}`);
        continue;
      }
      if (!names.has(installer)) {
        problems.push(`latest.json points ${platform} at ${installer}, which is not on the release`);
      } else if (!names.has(`${installer}.sig`)) {
        problems.push(`No signature file ${installer}.sig on the release for ${platform}`);
      }
    }
  }

  return problems;
}

async function githubJson(url, token, accept = 'application/vnd.github+json') {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: accept } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

async function loadFromGitHub(repo, tag) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  // A draft release is not returned by /releases/tags/{tag}; list instead.
  const releases = await (await githubJson(`https://api.github.com/repos/${repo}/releases?per_page=100`, token)).json();
  const release = releases.find((r) => r.tag_name === tag);
  if (!release) throw new Error(`No release found for tag ${tag}`);
  const assetNames = (release.assets ?? []).map((a) => a.name);
  const asset = (release.assets ?? []).find((a) => a.name === 'latest.json');
  let latest = null;
  if (asset) {
    try {
      const res = await githubJson(`https://api.github.com/repos/${repo}/releases/assets/${asset.id}`, token, 'application/octet-stream');
      latest = JSON.parse(await res.text());
    } catch (err) {
      console.error(`Could not read latest.json: ${err.message}`);
    }
  }
  return { assetNames, latest };
}

function loadFromFiles(releaseFile, latestFile) {
  const release = JSON.parse(fs.readFileSync(releaseFile, 'utf8'));
  let latest = null;
  if (latestFile && fs.existsSync(latestFile)) {
    try {
      latest = JSON.parse(fs.readFileSync(latestFile, 'utf8'));
    } catch {
      latest = null;
    }
  }
  return { assetNames: (release.assets ?? []).map((a) => a.name), latest };
}

async function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  let input;
  if (arg('release-json')) input = loadFromFiles(arg('release-json'), arg('latest-json'));
  else if (arg('repo') && arg('tag')) input = await loadFromGitHub(arg('repo'), arg('tag'));
  else throw new Error('usage: --repo OWNER/REPO --tag TAG | --release-json FILE [--latest-json FILE]');

  console.log('Assets on the release:');
  for (const name of input.assetNames) console.log(`  ${name}`);
  const problems = checkUpdaterAssets(input);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`- ${problem}`);
    console.error('The release is NOT safe to publish.');
    process.exit(1);
  }
  console.log('Updater assets validation passed');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
