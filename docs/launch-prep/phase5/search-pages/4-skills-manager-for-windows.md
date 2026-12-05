---
title: "A skills manager for Windows: install, deploy and inspect Claude Code and Codex skills"
slug: skills-manager-for-windows
keyword: skills manager for Windows
status: DRAFT, do not publish
---

# A skills manager for Windows: install, deploy and inspect Claude Code and Codex skills

**Agent Hangar is a free Windows app that keeps one library of AI agent skills and deploys them to Claude Code, Codex, Cursor, Gemini CLI and others, then shows what each agent loads and what it costs.**

## What a skills manager should do
1. **One library, many agents.** Install a skill once (from a Git repo, a folder, a `.zip` or skills.sh), then deploy it to any agent by symlink or copy.
2. **Presets.** Switch a named set of skills per agent or per project, so an agent loads only what the job needs.
3. **Updates.** See which Git skills have a newer version and how many commits behind they are.
4. **Duplicates.** Find the same skill in several agent folders and keep one, with the others moved to a trash folder.
5. **Cost.** Show the tokens every message carries, against the agent's budget.

## Why Windows needs its own
Skills are folders, often with links inside them, and Windows has its own limits: symlinks need Developer Mode or elevation, and paths over 260 characters fail in many tools. Agent Hangar deploys by symlink or by copy, in copy mode it skips a link inside a skill and tells you which one, and it installs and deploys skills with very long names.

## Install
Download the installer from the [latest release](https://github.com/adham-2002/agent-hangar/releases/latest). Windows may show "Windows protected your PC" because the installer is not code-signed yet: choose **More info**, then **Run anyway**.

*Free, MIT licensed, no account, nothing is sent anywhere.*
