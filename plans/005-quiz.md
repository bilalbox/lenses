# 005 Recover partial quiz loads

Planned at `5353715` on 2026-12-15 · P1 · M effort · MED risk · correctness · Requires 004

## Current state and impact

src/components/quiz/useQuizPools.ts:51 uses `Promise.all(CURATED_SURAHS.map((n) => loadLayer("surah", n)))`. One rejection discards successful banks. src/components/QuizScreen.tsx:133 returns when `irabPool.length === 0 && sarfPool.length === 0` and line 187 shows a skeleton.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/components/quiz/useQuizPools.ts src/components/QuizScreen.tsx src/lib/quizSession.ts src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/quizPools.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/components/quiz/useQuizPools.ts src/components/QuizScreen.tsx src/lib/quizSession.ts src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/quizPools.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/005-quiz`. Commit one logical change after verification with an imperative title such as “Recover partial quiz loads”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/quizPools.test.ts` (create if absent). Exercise production pool selection and seed decisions with one missing surah, both grammar pools empty but independent bank ready, all failed, empty success, disabled optional lens, retry and late background success. Assert no terminal state maps to a skeleton and no duplicate seed. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/quizPools.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Collect successes per curated file as the extended wave already does. Record pending, failed and genuinely empty outcomes per enabled lens. Seed when the requested pool is usable independently of grammar. Show localized retry and choices of available lenses when it cannot load. Never silently switch the requested lens. Keep optional flags and ignore stale retries. Preserve scores and active questions when background files arrive. Match the typed t.common keys in src/lib/i18n/types.ts and supply English, Arabic and Indonesian strings together. Reuse existing banner and button styles. Run `pnpm exec vitest run tests/unit/quizPools.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/quizPools.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Keep the existing quiz question formats. Stop if an independent bank requires missing verse data and cannot produce valid questions without it. Stop and report if the scope must expand or a check still fails after two attempts.
