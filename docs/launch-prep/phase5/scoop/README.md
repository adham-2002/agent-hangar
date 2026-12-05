# scoop manifest (prepared only)

`agent-hangar.json` is for your own bucket (a repository named `scoop-bucket`, file under `bucket/`),
or for submission to a public bucket. Nothing is published.

Fill `hash` from the released file:
```powershell
scoop hash agent-hangar.json   # after downloading, or: (Get-FileHash setup.exe -Algorithm SHA256).Hash
scoop install .\agent-hangar.json   # local test
```
`checkver` and `autoupdate` let scoop's own checker follow new GitHub releases.

**Untested.** I could not run scoop here. It unpacks the NSIS installer with 7-Zip instead of running it
(the usual scoop pattern for NSIS apps), so the app is portable under `~\scoop\apps\agent-hangar`; check that
the exe starts and that `pre_install` removed only installer leftovers, using `scoop install .\agent-hangar.json`
on a spare machine before you publish a bucket.
