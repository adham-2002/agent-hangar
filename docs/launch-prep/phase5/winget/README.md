# winget manifest (prepared only, no pull request)

Files follow manifest schema 1.6.0 for package `Adham2002.AgentHangar`. Change the identifier
if you want a different publisher segment (it cannot be changed later without a new package).

## Before submitting (you do this, after the release is published)
1. Fill `InstallerSha256` from the **released** file, not a local build (CI output differs):
   ```powershell
   curl.exe -L -o setup.exe "https://github.com/adham-2002/agent-hangar/releases/download/v1.55.0/Agent.Hangar_1.55.0_x64-setup.exe"
   (Get-FileHash setup.exe -Algorithm SHA256).Hash
   ```
   GitHub replaces spaces in asset names with dots; open the release page and copy the real link into `InstallerUrl`.
2. Validate: `winget validate --manifest winget`
3. Test locally: `winget install --manifest winget` (needs `winget settings --enable LocalManifestFiles`).
4. Submit with `wingetcreate submit` or a pull request to `microsoft/winget-pkgs`. **Not done: needs your approval.**

Note: an unsigned installer is accepted by winget, but the validation pipeline runs SmartScreen and antivirus checks, and
a brand-new unsigned exe can be flagged. Expect a possible manual review.
