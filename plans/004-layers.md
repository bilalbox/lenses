# 004 Prefer settled layer data on return navigation

Planned at `5353715` on 2026-12-15 · P1 · S effort · MED risk · correctness · Requires —

## Current state and impact

src/lib/layers.ts:148 skips `if (!url || settled.has(url)) return` while lines 169–172 return matching local state. A cancelled A callback can leave loading true after A resolves during B.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/lib/layers.ts tests/unit/layers.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/lib/layers.ts tests/unit/layers.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/004-layers`. Commit one logical change after verification with an imperative title such as “Prefer settled layer data on return navigation”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/layers.test.ts` (create if absent). Use deferred promises with a Vitest React hook harness or extract the state selection helper used by useRequest. Start A then B, settle A while cancelled, return to A before B completes. Assert immediate A data, loading false, no duplicate fetch and no B overwrite. Cover disabled, rejected and between-render-and-effect completion. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/layers.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Use the existing stateFor cache path when the active URL has settled even if local state matches. Keep disabled requests idle, retain genuine errors and cancellation guards. Cover the render-to-effect gap by synchronizing a newly settled entry if the render still reported loading. Avoid a setState loop. Keep loadLayer signatures and request deduplication. Run `pnpm exec vitest run tests/unit/layers.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/layers.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Review all shared hook consumers. Stop if reproducing requires new runtime dependencies. Stop and report if the scope must expand or a check still fails after two attempts.
