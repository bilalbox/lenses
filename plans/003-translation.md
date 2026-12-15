# 003 Retry transient translation failures

Planned at `5353715` on 2026-12-15 · P1 · S effort · LOW risk · correctness · Requires —

## Current state and impact

src/lib/translation.ts:43–47 stores the promise after `.catch(() => "")`. The empty result prevents later requests for the same verse until reload.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/lib/translation.ts tests/unit/translation.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/lib/translation.ts tests/unit/translation.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/003-translation`. Commit one logical change after verification with an imperative title such as “Retry transient translation failures”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/translation.test.ts` (create if absent). Stub fetch with a rejection then valid text for the same key. Assert empty then trimmed text then a memory hit, exactly two calls. Repeat for HTTP failure, malformed JSON and blank text. Test concurrent calls and quota failure. Reset module cache between cases. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/translation.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Keep the empty-string return contract used by src/lib/readerLayers.ts:81. After normalizing failures and whitespace, delete only the matching in-flight promise from translationCache on empty resolution. Retain nonempty memory and storage hits. Preserve language-specific keys and concurrent deduplication. Run `pnpm exec vitest run tests/unit/translation.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/translation.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Avoid automatic retry loops. Stop if callers require rejected promises. Stop and report if the scope must expand or a check still fails after two attempts.
