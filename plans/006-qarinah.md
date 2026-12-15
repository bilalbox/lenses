# 006 Use the active Balagha mode for progress

Planned at `5353715` on 2026-12-15 · P2 · S effort · LOW risk · correctness · Requires —

## Current state and impact

src/components/quiz/QuizFrame.tsx:83 calls `progress(session)` while src/lib/quizSession.ts:225–230 checks `bq?.item.mode === "spot_qarinah"`. Without the question only metType overlaps, producing 2/5 after completion.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/components/quiz/QuizFrame.tsx src/components/quiz/BalaghaLens.tsx src/lib/quizSession.ts tests/unit/quizSession.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/components/quiz/QuizFrame.tsx src/components/quiz/BalaghaLens.tsx src/lib/quizSession.ts tests/unit/quizSession.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/006-qarinah`. Commit one logical change after verification with an imperative title such as “Use the active Balagha mode for progress”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/quizSession.test.ts` (create if absent). Build both question modes and use reduceQuizSession to fill fields. Assert Spot starts 1/4 and reaches 4/4 through qarinahWord, metType, domainPair. Map Pillars ends 5/5. Exercise the frame wiring through a render test or the production helper supplying its counts. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/quizSession.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Pass the typed Balagha question from BalaghaLens.tsx:484 into QuizFrame via an optional typed prop and forward it to progress. Alternatively pass the calculated progress from the typed caller. Keep other lens defaults. Use the existing required function as the single field list. Leave grading and step navigation unchanged. Run `pnpm exec vitest run tests/unit/quizSession.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/quizSession.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Keep mode-specific counts aligned with crumbs. Stop if the four Spot steps at BalaghaLens.tsx:114–136 have changed. Stop and report if the scope must expand or a check still fails after two attempts.
