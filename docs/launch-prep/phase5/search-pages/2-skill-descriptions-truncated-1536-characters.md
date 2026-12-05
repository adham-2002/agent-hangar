---
title: "Skill descriptions truncated at 1,536 characters: what is lost and how to fix it"
slug: skill-descriptions-truncated-1536-characters
keyword: skill descriptions truncated 1536 characters
status: DRAFT, do not publish
---

# Skill descriptions truncated at 1,536 characters: what is lost and how to fix it

**Claude Code keeps at most 1,536 characters of a skill's description in its skill listing (`maxSkillDescriptionChars`). Anything after that is cut, and the cut part is usually the "use this when..." sentence that makes the skill trigger.**

## Why the end matters
Claude decides whether to use a skill from its description alone, before it reads the skill body. Descriptions tend to start with *what the skill is* and end with *when to use it* and example triggers. With the end gone, the skill may still be listed but never match your request.

## Check yours
1. Find the `description:` line in each `SKILL.md`.
2. Count characters. Anything over 1,536 loses its tail.
3. Move the trigger conditions to the front, keep the rest short, and push detail into the body of the skill, which is only read after the skill triggers.

A quick shell check for a folder of skills:

```bash
for f in ~/.claude/skills/*/SKILL.md; do
  n=$(grep -m1 '^description:' "$f" | wc -c)
  [ "$n" -gt 1536 ] && echo "$n  $f"
done
```
(Multi-line descriptions need a YAML-aware count; this catches the common one-line case.)

## Let a tool do it
[Agent Hangar](https://github.com/adham-2002/agent-hangar) marks every skill whose description is cut, per agent, next to the tokens it costs. Windows, free, no data sent anywhere.

*Limit measured on Claude Code 2.1.337. Other agents set their own limits.*
