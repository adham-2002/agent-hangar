# Agent Hangar: see what your AI agents load, and what it costs you

**See what your agents load and how much you pay for it on every message.**

![Agent Hangar Insights: tokens per message for Claude Code, a budget bar and the cost of each skill](../../../assets/screenshots/insights.png)

Claude Code, Codex and Cursor list every installed skill and plugin in each session before you type anything. Agent Hangar shows that listing as one number, draws the agent's budget as a line, and marks the skills whose description gets cut.

- **A number per agent:** "3 skills, about 3.5k tokens in every message."
- **A budget line:** green inside the budget, a warning once the listing goes over.
- **Truncated skills marked:** a skill whose description is cut will not trigger when you expect it to.
- **Duplicates found:** the same skill in two folders, with one button to keep one and move the rest to a trash folder (nothing is deleted).
- **Updates counted:** "Update, 12 commits behind", not just "update available".

## Download

[**Download for Windows** (v1.55.0, 13.6 MB)](https://github.com/adham-2002/agent-hangar/releases/latest)

Windows 10 or 11, 64-bit. No account. Nothing is sent anywhere (see Privacy in the README).

## Install in under two minutes

1. Download `Agent Hangar_1.55.0_x64-setup.exe` and run it.
2. Windows may show **"Windows protected your PC"**, because the installer is not code-signed yet. Click **More info**, then **Run anyway**.
   ![SmartScreen: click More info, then Run anyway](../../../assets/screenshots/smartscreen.png) *(screenshot to take, see `docs/RELEASE.md` step 2)*
3. Open Agent Hangar. It finds the agents already on your machine. Open **Insights**.

No internet on the machine? Use the offline installer from the same release page (about 297 MB, it carries the WebView2 runtime).

## Questions

- **Does it change my skills?** Only when you press a button that says so. Removing a duplicate moves it to `~/.agent-hangar/trash`.
- **Mac or Linux?** Windows only for now. The command-line tool `agent-hangar-cli` is also published for Linux.
- **Source and issues:** https://github.com/adham-2002/agent-hangar
