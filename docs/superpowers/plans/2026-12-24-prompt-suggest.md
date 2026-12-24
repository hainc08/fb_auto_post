# AI Prompt Suggestion Plan

> Executed inline (native) after the design was approved on 2026-12-24.

**Goal:** From a short brief, build the whole prompt set of a content domain, try it, apply it with one-step undo.

**Spec:** `docs/superpowers/specs/2026-12-24-prompt-suggest-design.md`

## Global constraints
- Branch `feature/prompt-suggest`. Schema additive only; `prisma/hostinger-schema.sql` updated too.
- Vietnamese copy, English code. Tests never reach real Gemini.
- The member's knowledge, forbidden topics and sample post are copied verbatim, never rewritten by AI.
- The layout lives in the format, never in the writing prompt (replies, Reel scripts and idea suggestions read that one).

## Review focus
- Applying over a `legacyPrompt` format: it must use the new prompt (flag off), and get the flag back on undo.
- Undo of a domain never saved (`writingPrompt` null): null again, not ''.
- A tab opened before a change: saving it is refused (409 `STALE`), nothing overwritten.
- No knowledge and no sample: no example post, even when the AI returns one.
- The default format changed or deleted since: undo restores the domain and says the format was not restored.

## Tasks
1. **Pure module** `src/lib/prompt-suggest.ts`: brief schema, `LAYOUTS`, `buildBriefPrompt`, `assembleBundle`. Tests `tests/prompt-suggest.test.ts`.
2. **Schema + service + routes**: `promptBrief`, `promptBackup`; `src/services/prompt-suggest.service.ts`; `src/routes/domain-prompts.routes.ts` (`POST /api/domains/prompt-suggestion`, `/prompt-trial`, `/:id/prompt-apply`, `/:id/prompt-restore`); the domain view hides the backup. Tests `tests/prompt-suggest.db.test.ts`, isolation table.
3. **Stale save guard**: optional `expectedUpdatedAt` on `PATCH /api/domains/:id`, `PATCH /api/formats/:id` and `prompt-apply`; the screen always sends it.
4. **Screen**: `client/src/components/PromptSuggest.tsx`, opened from `DomainsPage.tsx`; undo button. Verify with tsc, lint, build and a browser check.
5. **Docs and full run**: `CLAUDE.md`, `ROADMAP.md`, all suites.
6. **Before release (needs a real Gemini key)**: the 15-post acceptance run of spec §7.
