# B008. Agent answer quality for analysis and proposals: reply style, the Automático judge, prompt weight, history cap and router calls

- Status: Proposed (fork `brand`) — **review done 2026-12-27 from code and real GSF runs; changes to agree and
  measure before touching anything** (see "To refine")
- Date: 2026-12-27
- Code (to review): `packages/engine/src/context.ts` (`HOW_YOU_WORK`, `PLAIN_WORDS_LINE`, "# How to reply"),
  `packages/engine/src/agent-style.ts`, `packages/engine/src/auto-model.ts`,
  `packages/engine/src/brains/model.ts`, `packages/providers/src/anthropic.ts` + `catalog.ts` (DeepSeek effort map),
  `packages/config/src/schema.ts` (`AGENT_CONTEXT_MESSAGES`, `AUTO_*` constants live in code)
- Builds on: ADR 0147 (how agents talk to a person: simple vs technical), ADR 0139 (Automático: model tier and
  effort per run), ADR 0173 (approvals level), ADR 0032 (model brain)
- Related: `ops/AGENTS.md` §4.b (update recipe), ADR B005 (agent records)

## Context

The same question about solving a problem or proposing how to do something was asked to the Pi coding harness
and to Glix in GSF, **with the same LLM** (`deepseek-flash`). Pi's answer is read as clearly better. The loop's
mechanics are not the cause: parallel tool calls, 1M window, prompt caching, 50k-char tool results, 100 hops and
resumption after approvals all worked in the runs inspected (24 calls, 4.5 min, 16,349 output tokens for one
diagnostic question on 2026-12-26 01:04).

What differs is the **behaviour policy** around the loop. Measured on GSF (2026-12-27):

| # | Lever | Evidence | Effect |
| --- | --- | --- | --- |
| 1 | Reply style **`simple` by default** | all 7 GSF members have `organization_members.agent_style = NULL` → `PLAIN_WORDS_LINE` + "# How to reply": *"one or two short everyday sentences"*, no tool names/paths/codes/JSON, *"write like a colleague texting, not a report"*, no headings, *"as short as the news"*, more only if asked or inside `<details>` (ADR 0147) | answers are deliberately terse and non-technical; a technical `agent_style` adds one per-turn line (`TECHNICAL_STYLE_LINE`) that lifts the tools-named hold-back but **does not remove the brevity rules from the cached prefix** |
| 2 | **Automático** (`model=auto`, `brain_effort=auto` on Glix, Marcus, Neo) | a judge (`jev-1.16.0`) picks tier+effort per run from the message text: greeting DM → `tier=small, effort=low (100%)`; diagnostic question → `medium/medium (91%/59%)`; `AUTO_SMALL_P=0.75`, `AUTO_HIGH_P=0.6`, choice kept 1 h (`AUTO_KEEP_MS`). DeepSeek maps `output_config.effort`: low→low, medium→high, high→high; thinking on by default | short questions can be answered with **low reasoning**; `small` = `deepseek-flash`, `large` = `deepseek-v4-pro`. A pinned model on the API brain sends no effort → DeepSeek default **high** |
| 3 | System prompt of **68–70k chars (~17k tokens)** | `# How you work` 24k chars, role+instructions 11k, `# What you can do` 10k, notebook 3.9k, workspace 3.6k, memory 3.6k, skills 1.7k, summary 1.6k, plus recent actions/work/team/options ≈ 4.5k; the person's message is ~4k tokens | attention dominated by ~200 imperatives, several pulling toward brevity; conflicts with depth |
| 4 | **History capped at 30 messages** (`AGENT_CONTEXT_MESSAGES`) and older turns replaced by `period_summary · unverified` | a `summary` call (5.8k in / 1.8k out) compacted the run at 01:05:44 and it resumed at 01:08:33 | the agent works over summaries and notes, not the verbatim thread |
| 5 | **Router/aux calls every run** | `auto_model` (1.7k in), `agent_status+ask_kind+tool_groups` (5k), `ask_check` (2.7k), `follow_through` (4.9k), + 1 `deepseek-flash` router call: **24 calls = 18 agent + 5 router + 1 summary**; tool groups chosen for the agent (`["more","sandbox","setup","database"]`); `follow_through` verdict `done` | seconds of latency, tool discovery turns, and nudges (may it close the turn, does the reply look like a question) |

For reference, the harness the answer was compared against keeps a short, neutral system prompt, runs the same
model at `reasoning_effort=high` always, keeps the whole session verbatim and has no house style filter.

## Decision (proposed)

Make the fork's workspaces answer **analysis and proposals with depth and technical detail**, without giving up
the product's value for non-technical chat (the brevity rules stay available as the `simple` style):

1. **Reply style**: set `technical` as the default for the fork's workspaces (or soften `PLAIN_WORDS_LINE` so the
   `simple` style does not cap *"more only if asked"* and does not forbid technical detail when the person is
   technical). Decide whether the technical style **removes** the brevity lines instead of only adding a per-turn
   override.
2. **Automático**: keep the tier upgrade (it is what brings `deepseek-v4-pro` on hard work) but raise the floor:
   `AUTO_SMALL_P` to ≥0.9, or never pick `small` on the API brain, and/or a minimum effort of `high` for analysis
   runs. Alternative, no code: pin Glix/Marcus to `deepseek-flash` (effort defaults to high) or `deepseek-v4-pro`.
3. **Prompt weight**: trim/deduplicate `HOW_YOU_WORK` and "# How to reply" (the biggest block is 24k chars);
   keep the safety and honesty rules; measure the cut with the eval set below.
4. **History**: raise `AGENT_CONTEXT_MESSAGES` (30 → 60/100) in the fork's servers; keep summaries for much older
   turns.
5. **Router calls**: evaluate turning off `ask_check` and `follow_through` for technical workspaces (keep
   `tool_groups`), or measuring their latency/quality impact before deciding.

## To refine (before changing code)

- **Update 2026-12-29 (upstream v0.1.42)**: upstream changed `packages/engine/src/auto-model.ts` (a new axis for a
  person's page shared beside the chat: `PAGE_CRITERIA`, `ACTS_P`, `playsFirst`, `acts`/`thinking`) and
  `packages/engine/src/context.ts` (+31 lines). `agent-style.ts` (`PLAIN_WORDS_LINE`) and `jev-key.ts` (only
  `JevOffError` moved to `jev-off.ts`) are unchanged, so the levers below stand; re-run the A/B on 0.1.42 before
  touching code.
- Write an **A/B eval set**: 5–10 of the user's own questions (problem solving, proposals, data reading) run in
  DEMO in the same hour with (a) today's configuration and (b) technical style + pinned model; score side by side.
- Decide where the defaults live: fork config (`AGENT_*` env in `packages/config/src/schema.ts`) or a fork-side
  code change in `context.ts`/`auto-model.ts`; a config default keeps the diff small on upstream updates.
- Check whether upstream already has a switch for `PLAIN_WORDS_LINE` and for `ask_check`/`follow_through` before
  forking them (the router lives in `packages/engine/src/router.ts`).
- Re-measure the system prompt cost after every trim (tokens per run in `usage_records`; the cache read is cheap
  at $6/M on DeepSeek, so the real cost is attention, not money).
- Decide whether to report the `plain` vs `technical` interaction (technical line does not lift `PLAIN_WORDS_LINE`)
  as an upstream issue.
- Keep `NEXT_SESSION.md` pointing here while this stays open.
