---
title: "Claude Code skills not loading: 4 causes and how to check each"
slug: claude-code-skills-not-loading
keyword: Claude Code skills not loading
status: DRAFT, do not publish
---

# Claude Code skills not loading: 4 causes and how to check each

**If a Claude Code skill is installed but never triggers, one of four things is usually true: it is in the wrong folder, a same-named copy shadows it, its description was cut off, or the skill listing is over budget and your skill lost its description.** Here is how to check each, and how to see all four at once in Agent Hangar.

## 1. It is in the wrong folder
Claude Code reads skills from `~/.claude/skills/<name>/SKILL.md` (all projects) and `<project>/.claude/skills/<name>/SKILL.md` (one project). A skill one level too deep, or without a `SKILL.md` file, is not listed. Run `/context` and look at the Skills section: if the skill is not named there, it is not loaded.

## 2. A copy with the same name shadows it
When a user skill and a project skill share a name, only one is used. In our test, 18 of 20 project skills showed in `/context` because two were shadowed by same-named user skills. Search your folders for the name (`~/.claude/skills`, `~/.agents/skills`, the project's `.claude/skills`).

## 3. The description was cut off
Claude Code cuts a skill's description at 1,536 characters in the listing. The part that says *when to use it* is usually at the end, so it is the part that disappears. See the [truncated descriptions guide](skill-descriptions-truncated-1536-characters.md).

## 4. The listing is over budget
Every skill's name and description is listed in each session, and the whole list shares one budget. In our measurements it was about 10,000 tokens on the current models, and it scales with the model's context window. Past that, Claude Code keeps the names and drops descriptions (`/context` then shows `< 20` for the skill). A skill without a description has nothing to match your request against.

We measured the same Skills line (about 10k) at 20, 60 and 160 skills, so adding skills past the budget costs you triggering quality, not tokens.

## See all four at once
[Agent Hangar](https://github.com/adham-2002/agent-hangar) reads your agent folders and shows the listing per agent: tokens per message, a budget bar, the skills whose description is cut, and duplicates across folders. Windows, free, nothing leaves your machine.

*Measured on Claude Code 2.1.337 with `claude-sonnet-5-5`. The budget formula is not documented, so treat 10k as an observation, not a promise.*
