# Releasing Agent Hangar

Decisions, checks and the exact steps for a release. Nothing here runs by itself:
a release starts only when you push a `v*` tag.

## Decisions

| Topic | Decision |
|---|---|
| Windows code signing | **None for now.** The installer is unsigned; Windows SmartScreen may warn on first install (README explains how to continue). Add signing later without changing the app. |
| macOS | **Not built or shipped.** The release workflow builds Windows x64, Linux x64 and Linux arm64. |
| Identifier | `com.agentskills.desktop` is unchanged, so settings and in-app updates keep working. |
| Languages | English only. |
| WebView2 | The installer embeds the bootstrapper; `npm run tauri:build:offline` makes a separate full-runtime installer for machines with no internet. |

In-app updates are signed separately from Windows code signing, with the updater
key (`TAURI_SIGNING_PRIVATE_KEY`), so they work whether or not the installer is
code-signed.

## What stops a bad release

The release workflow publishes only if every step before it succeeded:

1. `build` (one leg per platform) fails if the updater signing key secret is
   missing ("Require the updater signing key"), so no unsigned update is made.
2. `verify-updater-assets` runs `scripts/verify-updater-assets.mjs` against the
   draft release. It fails unless `latest.json` exists, each updater platform
   has a signed entry, the installer it names and that installer's `.sig` are on
   the release, and every CLI binary is attached.
3. `publish-release` has `needs: [build, verify-updater-assets]`, so it is
   skipped when either fails.

The script is covered by `scripts/verify-updater-assets.test.mjs`, including
"`latest.json` removed on purpose ⇒ exit 1, not safe to publish". To try it by
hand against saved JSON:

```bash
node scripts/verify-updater-assets.mjs --release-json release.json --latest-json latest.json
```

## Repository secrets (names only)

Settings → Secrets and variables → Actions must hold:

- `TAURI_SIGNING_PRIVATE_KEY` — the updater private key matching the `pubkey` in `src-tauri/tauri.conf.json`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` — only if that key has a password

Apple, Azure and certificate secrets are not used.

## Updating from an older install

A build made before the updater key changed (the original v1.54.0 release) trusts
the old public key, so it **cannot verify** an update signed with the current key.
Anyone on that build installs the new version by hand once; from then on updates
work in-app.

## Running a release

On `launch-prep` (version already prepared as 1.55.0, tests green):

```bash
# 1. publish the branch and merge it (a pull request on GitHub, merged with --merge)
git push -u origin launch-prep

# 2. after the merge, on main
git switch main && git pull
git tag -a v1.55.0 -m "v1.55.0"
git push origin v1.55.0        # starts "Build & Release"; it makes a DRAFT, verifies it, then publishes
```

Watch the run. If `Verify updater assets` fails, the draft stays unpublished;
read its output, fix, and re-run. To abandon: delete the draft release and the tag.

## Clean-machine test (Windows 11, no WebView2, no internet)

Use a fresh Windows 11 VM (or Windows Sandbox) and a snapshot you can roll back.

1. **Prepare:** copy `Agent Hangar_1.55.0_x64-offline-setup.exe` (from
   `npm run tauri:build:offline`) into the VM, then disconnect it from the network.
   Confirm WebView2 is absent: *Settings → Apps* shows no "Microsoft Edge WebView2 Runtime".
2. **Install:** run the offline installer. Expect SmartScreen's "Windows protected your PC":
   choose *More info → Run anyway*, and take a screenshot for the README/download page.
   Expect install to finish with no error and a Start Menu entry "Agent Hangar".
3. **First run:** start it. Expect the window "Agent Hangar" and an empty library.
   `agent-hangar.exe` should appear in Task Manager (Details).
4. **Add a skill:** in the app, add a skill from a local folder containing a `SKILL.md`.
   Expect it in the list and a folder under `%USERPROFILE%\.agent-hangar\skills\`.
5. **Close and reopen:** quit from the tray, start again. Expect the skill still listed.
6. **Update path (needs network):** with the VM online and a newer release published,
   *Settings → Check for updates → Install*. Expect the restart prompt and the new version.
7. **Uninstall:** *Settings → Apps → Agent Hangar → Uninstall*.
   - Without ticking "Delete the application data": app files and shortcuts are removed.
   - With it ticked: also removes `%APPDATA%\com.agentskills.desktop` and
     `%LOCALAPPDATA%\com.agentskills.desktop` (window state, logs, saved preferences).
   - In both cases the library `%USERPROFILE%\.agent-hangar` (your skills and database) and
     `%APPDATA%\agent-hangar` (config) are **kept**. Confirm that; delete them by hand for a full wipe.

Record: install result, any error text, what uninstall left, and the screenshots.

## Upgrading from the old name

On first launch of this version the app moves an existing install from
`%USERPROFILE%\.skills-manager` to `%USERPROFILE%\.agent-hangar`, renames the database
and the config folder, rewrites stored paths and re-links deployed skills. Test it on
a copy of an old install in the VM before the first public release.
