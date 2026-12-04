# Following the original project

Agent Hangar is a fork of
[xingkongliang/skills-manager](https://github.com/xingkongliang/skills-manager)
(MIT). The original keeps shipping features and fixes. This page is how to take
the ones you want without breaking Agent Hangar's own changes.

## The idea

- **Never merge upstream `main` wholesale.** The fork has changed too much for a
  big merge to be safe, and you would also get things you don't want.
- **Take commits one at a time, with `git cherry-pick -x`.** The `-x` writes
  "cherry picked from commit …" into the message, so the tool knows what you
  already took.
- **Write down what you decided not to take** in `.upstream/skipped.txt`, so it
  stops showing up.
- **Do picks on a branch** (`upstream/<topic>`) and merge them as a PR after the
  tests pass, like any other change.

## Commands

```bash
npm run upstream                       # what's new upstream, and will it apply?
npm run upstream -- show 419961b       # what one commit changes
npm run upstream -- pick 419961b 53f351b
npm run upstream -- skip 4186e7f "we have our own Library redesign"
```

The report fetches the `upstream` remote (adding it if missing) and lists each
commit you have neither taken nor skipped, oldest first:

| Mark | Meaning |
|---|---|
| ✓ | Applies cleanly on your branch. "Touches your files" means it changes a file the fork also changed, so test that area. |
| ↳ | Only applies after an earlier upstream commit in the list. Pick them together, in order. |
| ! | Conflicts with the fork's changes in the files listed. It still can be taken, by hand. |

It tests each commit with `git merge-tree`, in memory, so your work tree is
never touched. Commits already here under a different hash (for example one
you copied by hand) are recognised by their content and left out.

Release bookkeeping and commits that only touch docs, CI or assets are listed
separately as "suggested to skip". Add `--all` to see skipped commits again.

## "Applies cleanly" is not "builds"

The report checks text, not code. A commit can apply without a conflict and
still call a function that an earlier upstream commit added. For example, the
Antigravity fix 8bce085 needed `resync_targets_to_sync_mode` from d7c5dc9.
So after every pick, run `npm test` and `cargo test`. If the build fails with a
missing function or type, `git log upstream/main -S <name>` finds the commit
that adds it. Pick that one first.

## When a pick conflicts

`pick` stops at the first conflict and lists the files. Then:

1. Open each file and keep both sides' intent. Wherever upstream's text says
   **"Skills Manager"**, keep **"Agent Hangar"**. The `brand.test.ts` test
   fails if the old name reaches a locale file.
2. `git add <files>` and `git cherry-pick --continue`.
3. Or give up on that commit with `git cherry-pick --abort` and skip it.

`pick` turns on git's `rerere` for this repository, so a conflict you solved
once is solved the same way automatically if it comes up again.

`README.md` and `CHANGELOG.md` are marked `merge=ours` in
`.gitattributes`: upstream's edits to them are dropped instead of
conflicting, because the fork writes its own.

## What keeps conflicts small

The rename to Agent Hangar changed only text people see. Names that are saved on
disk or shared between devices stay as upstream has them: the `~/.skills-manager`
data folder, the `com.agentskills.desktop` identifier, backup-repo formats, Rust
module names and code comments. That keeps most upstream commits applying
cleanly, and it keeps existing installs' data. The Cargo package, the app binary
and the CLI are renamed (`agent-hangar`, `agent-hangar-cli`), so a picked commit
that mentions `skills-manager-cli` needs that name changed. English is the only
shipped language: take upstream's `en.json` changes, skip the other locales and
the Chinese README and changelog. When adding a feature of your own, prefer new files
over large edits to upstream's files for the same reason.

## Automatic reminder

`.github/workflows/upstream-watch.yml` runs every Monday (and on demand from
the Actions tab). When upstream has commits you haven't taken or skipped, it
opens, or updates, one issue titled **"Upstream updates"** with the same table.
It closes the issue when there is nothing left.
