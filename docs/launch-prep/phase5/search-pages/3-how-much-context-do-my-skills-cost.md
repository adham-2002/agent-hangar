---
title: "How much context do my skills cost? A per-message number you can check"
slug: how-much-context-do-my-skills-cost
keyword: how much context do my skills cost
status: DRAFT, do not publish
---

# How much context do my skills cost? A per-message number you can check

**Every enabled skill and plugin is listed in each Claude Code session before you type anything. That listing is the always-on cost of your skills, and it is capped: about 10,000 tokens on the models we tested.**

## What counts
- **Always on:** each skill's name plus its description, in every message of the session. A typical skill costs 100 to 300 tokens.
- **When used:** the skill body, loaded only when the skill triggers. This can be thousands of tokens, but you pay it only when you use the skill.

## What we measured
Run `/context` and read the Skills section. In our test the Skills line stayed at about 10k tokens for 20, 60 and 160 skills. Past the budget Claude Code stops adding descriptions instead of adding tokens, so a bigger library does not cost more, it just matches worse. The budget grows and shrinks with the model's context window (about 1% on a 1M-window model).

| Skills in project | Skills line in `/context` |
|---|---|
| 20 | 10.0k |
| 60 | 10.0k |
| 160 | 9.9k |

## Get the number without guessing
[Agent Hangar](https://github.com/adham-2002/agent-hangar) shows tokens per message for each agent (Claude Code, Codex and others), with a budget bar and a warning when the listing goes over. Its per-skill estimates were within 3% of `/context` in our checks. Windows, free, nothing leaves your machine.

*Claude Code 2.1.337, `claude-sonnet-5-5`. The Codex budget in the app is an approximation.*
