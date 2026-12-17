# Skills for the MEHWAR build agent

Two upstream collections, selected and flattened. Markdown only: every executable
script, binary and font file was deliberately left out, so nothing in here runs on
its own. These are instructions to read, not tools to invoke.

Source and licence:
- `obra/superpowers` (MIT) — software-development methodology skills.
- `anthropics/skills` (per-skill licences, see the two LICENSE files) — Anthropic's
  own example and document skills.

## Read these first, in this order

1. `verification-before-completion/SKILL.md` — the one that matters most here. No
   completion claim without a command run in this same message and its output read.
   It lists the exact failure shapes: "should pass", "looks correct", trusting an
   agent's success report, linter for compiler. Three things went wrong on this
   project in one afternoon and all three are on its list.
2. `systematic-debugging/SKILL.md` — four-phase root cause process. The panel-motion
   episode is the case study: a CSS-property measurement was reported as evidence
   about a gsap animation, and the conclusion was wrong.
3. `writing-plans/SKILL.md` then `executing-plans/SKILL.md` — bite-sized tasks with
   exact file paths and a verification step per task. A step called "prove every
   lesson can be opened" would have caught nine unreachable curriculum lessons.
4. `test-driven-development/SKILL.md` — red/green/refactor, including how to prove a
   regression test actually fails before the fix.
5. `requesting-code-review/SKILL.md` — a review pass before reporting, looking for
   unsourced numbers and labels that claim more than the data.

## Read these when the work is visual

- `frontend-design/SKILL.md` — design direction, typography, and a list of the
  tells that make a page read as generated. Read it before reshaping any screen.
- `canvas-design/SKILL.md` — poster and canvas composition.
- `theme-factory/` — named palettes, as reference for theme work.
- `webapp-testing/SKILL.md` — driving a live web app and reading it back.

## Read these when work is split across agents

- `brainstorming/SKILL.md` — draw the intent out before building. Its companion
  visual-companion and server scripts are NOT included.
- `subagent-driven-development/SKILL.md` and `dispatching-parallel-agents/SKILL.md`
  — when several agents work at once, and how each task gets reviewed.

## How to use them here

Do not treat any of this as a menu. The superpowers set is one workflow that
references itself: brainstorm, write the plan, execute the plan under test, review,
verify, finish. Adopt it for anything larger than a small fix. For a one-line copy
change, skip it — the ceremony is overhead and the framework's own docs say so.

The one rule that is not optional, whatever the size: nothing is called done until
the thing itself has been checked, not something adjacent to it.
