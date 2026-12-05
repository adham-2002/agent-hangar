<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/agent-hangar-icon-dark.png" />
    <img src="assets/brand/agent-hangar-icon-light.png" width="96" alt="Agent Hangar logo" />
  </picture>
</p>

<h1 align="center">Agent Hangar</h1>

<p align="center">
  <strong>See what your agents load and how much you pay for it on every message.</strong>
</p>

<p align="center">
  <a href="https://github.com/adham-2002/agent-hangar/releases/latest"><strong>Download for Windows</strong></a>
</p>

<p align="center">
  <img src="assets/screenshots/insights.png" width="860" alt="Agent Hangar Insights: tokens per message for Claude Code, a budget bar, and the cost of each skill and plugin" />
</p>

- **One number per agent:** the tokens that Claude Code, Codex and others carry in every message, against the agent's budget, with a warning when the listing goes over.
- **See what gets cut:** skills whose description is truncated are marked, so you know which ones will not trigger.
- **Keep it tidy:** find duplicate skills across your agent folders and keep one (the rest go to a trash folder), and see how many commits behind each Git skill is.

## Install

1. Download the installer from the [latest release](https://github.com/adham-2002/agent-hangar/releases/latest) and run it.
2. If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway** (the installer is not code-signed yet; in-app updates are verified by their own signature).
3. Open Agent Hangar and go to **Insights**.

No internet on the machine? The release also has an offline installer (about 297 MB) with the WebView2 runtime inside.

## What it does

**Equip** — what each agent carries into a session
- **Skill library** — install skills from Git repos, local folders, `.zip` / `.skill` archives or the [skills.sh](https://skills.sh) marketplace into one central library, then deploy them to any agent by symlink or copy.
- **Packs** — skills from one source form a pack. The Library shows one card per pack with its health ("3 issues", "2 updates") and turns a whole pack on or off in one click.
- **Presets** — named sets of skills you switch per agent or per project. The sidebar dot shows how heavy each preset is (green / amber / red) and warns when its skills clash.
- **Claude Code plugins** — see every installed plugin and what it bundles, enable, update or remove them, with marketplace commands shown before they run.

**Inspect** — know what your agents actually load
- **Insights** — tokens per message for each agent, a budget line, skills whose description is cut, and duplicates across folders.
- **Quality checks** — lint skills for vague descriptions, oversized bodies, broken links and skills that trigger on the same requests.
- **Memory** — review Claude Code's per-project memory and `CLAUDE.md` files: stale paths, secrets, duplicates, an index that is too long. Delete safely (kept in a trash folder) or promote a memory to your global `CLAUDE.md` or to a skill.

**Maintain**
- **Update tracking** for Git-based skills and plugins, with the number of commits behind.
- **Backup & multi-device sync** to a private GitHub repository or any Git remote, with skill-aware merges.
- **CLI** — `agent-hangar-cli` drives the same library from a terminal, so your agents can install and deploy skills themselves without writing behind the app's back.

## Support

- Questions, bugs and ideas: [open an issue](https://github.com/adham-2002/agent-hangar/issues). Say which agent you use, what you did and what you expected.
- Your library lives in `~/.agent-hangar`. An existing library from an older version, its database and its settings are moved there automatically the first time the app starts, and every deployed skill link is re-pointed.

## Privacy

Agent Hangar has no account, no telemetry and no analytics, and it sends no data about you or your skills to anyone. Everything it reads (your agent folders, skills, memory files) stays on your machine.

It connects to the internet only when you ask it to or to check for updates:

| What | Where | When |
|---|---|---|
| App updates | `github.com` releases | When the app checks for a new version |
| Install and update skills | the Git host in the skill's address (usually `github.com`, `gitlab.com`) | When you install a skill or check it for updates (automatic skill checks are off by default) |
| Marketplace search | `skills.sh` | When you open the marketplace |
| Backup and sync | the Git remote you set (a private GitHub repository, for example) | Only if you turn backup on |

## Build from source

You need Node.js 20+, Rust stable and the [Tauri prerequisites](https://tauri.app/start/prerequisites/):

```bash
npm install
npm run tauri:dev      # run in development
npm run tauri build    # build an installer
```

The app identifier (`com.agentskills.desktop`) is deliberately **unchanged**, so existing settings and in-app updates keep working.

## License

MIT — see [LICENSE](LICENSE). The original copyright notice is kept as the license requires.
