import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkUpdaterAssets, EXPECTED_CLI_ASSETS, EXPECTED_PLATFORMS } from './verify-updater-assets.mjs';

const INSTALLERS = {
  'windows-x86_64': 'Agent.Hangar_1.55.0_x64-setup.exe',
  'linux-x86_64': 'Agent.Hangar_1.55.0_amd64.AppImage',
  'linux-aarch64': 'Agent.Hangar_1.55.0_aarch64.AppImage',
};

function goodRelease() {
  const assetNames = [
    'latest.json',
    ...EXPECTED_CLI_ASSETS,
    ...Object.values(INSTALLERS),
    ...Object.values(INSTALLERS).map((n) => `${n}.sig`),
  ];
  const platforms = Object.fromEntries(
    EXPECTED_PLATFORMS.map((p) => [p, { signature: 'c2ln', url: `https://github.com/o/r/releases/download/v1.55.0/${INSTALLERS[p]}` }]),
  );
  return { assetNames, latest: { version: '1.55.0', platforms } };
}

describe('checkUpdaterAssets', () => {
  it('accepts a complete release', () => {
    expect(checkUpdaterAssets(goodRelease())).toEqual([]);
  });

  it('refuses a release without latest.json', () => {
    const r = goodRelease();
    r.assetNames = r.assetNames.filter((n) => n !== 'latest.json');
    r.latest = null;
    expect(checkUpdaterAssets(r)).toContain('Missing updater metadata asset: latest.json');
  });

  it('refuses a latest.json that cannot be read', () => {
    const r = goodRelease();
    r.latest = null;
    expect(checkUpdaterAssets(r).join('\n')).toMatch(/could not be read/);
  });

  it('refuses an installer without its .sig file', () => {
    const r = goodRelease();
    r.assetNames = r.assetNames.filter((n) => n !== `${INSTALLERS['windows-x86_64']}.sig`);
    expect(checkUpdaterAssets(r).join('\n')).toMatch(/No signature file Agent\.Hangar_1\.55\.0_x64-setup\.exe\.sig/);
  });

  it('refuses a platform with no signed entry', () => {
    const r = goodRelease();
    delete r.latest.platforms['linux-aarch64'];
    r.latest.platforms['windows-x86_64'].signature = '';
    const text = checkUpdaterAssets(r).join('\n');
    expect(text).toMatch(/missing a signed updater entry for linux-aarch64/);
    expect(text).toMatch(/missing a signed updater entry for windows-x86_64/);
  });

  it('refuses a latest.json that points at an asset not on the release', () => {
    const r = goodRelease();
    r.assetNames = r.assetNames.filter((n) => n !== INSTALLERS['linux-x86_64']);
    expect(checkUpdaterAssets(r).join('\n')).toMatch(/which is not on the release/);
  });

  it('refuses a release missing a CLI binary', () => {
    const r = goodRelease();
    r.assetNames = r.assetNames.filter((n) => n !== 'agent-hangar-cli-Windows-x64.exe');
    expect(checkUpdaterAssets(r)).toContain('Missing CLI release asset: agent-hangar-cli-Windows-x64.exe');
  });
});

describe('the command the workflow runs', () => {
  const script = path.join(__dirname, 'verify-updater-assets.mjs');
  function run(release, latest) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-updater-'));
    const releaseFile = path.join(dir, 'release.json');
    fs.writeFileSync(releaseFile, JSON.stringify({ assets: release.assetNames.map((name) => ({ name })) }));
    const args = [script, '--release-json', releaseFile];
    if (latest) {
      const latestFile = path.join(dir, 'latest.json');
      fs.writeFileSync(latestFile, JSON.stringify(latest));
      args.push('--latest-json', latestFile);
    }
    const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
    fs.rmSync(dir, { recursive: true, force: true });
    return result;
  }

  it('exits 0 for a good release', () => {
    const r = goodRelease();
    const result = run(r, r.latest);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Updater assets validation passed');
  });

  it('exits 1 and says so when latest.json is removed on purpose', () => {
    const r = goodRelease();
    r.assetNames = r.assetNames.filter((n) => n !== 'latest.json');
    const result = run(r, null);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Missing updater metadata asset: latest.json');
    expect(result.stderr).toContain('NOT safe to publish');
  });

  it('exits 1 with a usage message when it is given nothing to check', () => {
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('usage');
  });
});
