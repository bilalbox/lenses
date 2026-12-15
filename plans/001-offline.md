# 001 Report verified offline coverage

Planned at `5353715` on 2026-12-15 · P1 · S effort · MED risk · correctness · Requires —

## Current state and impact

src/lib/library.ts:78–82 increments `done += 1` after catch. src/components/SettingsModal.tsx:258 treats `library.done >= library.total` as available. A learner can disconnect with missing files.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/lib/library.ts src/components/SettingsModal.tsx src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/library.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/lib/library.ts src/components/SettingsModal.tsx src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/library.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/001-offline`. Commit one logical change after verification with an imperative title such as “Report verified offline coverage”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/library.test.ts` (create if absent). Mock storage, service worker control and fetch. Check one rejected fetch, HTTP error, successful response without cache entry, delayed cache write, late subscription, retry success, no controller and Data Saver. Only full verified coverage can show ready. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/library.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Keep the existing URL list, three workers and Data Saver bypass. Separate processed from verified counts. After successful reads check the exact URLs in the existing lenses-quran cache (vite.config.ts:68), allowing bounded time for Workbox writes. Treat absent control, unavailable storage and verification failures as unconfirmed. Replay final state to new subscribers. Render localized incomplete status with retry in Settings. Retry missing URLs only and prevent overlapping runs. Match the typed t.common keys in src/lib/i18n/types.ts and supply English, Arabic and Indonesian strings together. Reuse existing banner and button styles. Run `pnpm exec vitest run tests/unit/library.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/library.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Keep the Workbox cache name synchronized. Stop if verification requires changing cache policy. Stop and report if the scope must expand or a check still fails after two attempts.
