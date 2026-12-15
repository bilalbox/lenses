# 007 Separate public and complete dataset rebuilds

Planned at `5353715` on 2026-12-15 · P2 · S effort · LOW risk · DX · Requires —

## Current state and impact

README.md:20 promises `pnpm data:all # rebuild every JSON file from the upstream sources, in order`. package.json:17 ends at `pnpm data:quiz`. scripts/build_balagha.py:476–479 writes the missing layer and quiz. scripts/build_irab_dictionary.py:58–70 requires a local EPUB.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- package.json README.md tests/pipeline/test_pipeline.py` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `package.json README.md tests/pipeline/test_pipeline.py` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/007-rebuild`. Commit one logical change after verification with an imperative title such as “Separate public and complete dataset rebuilds”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/pipeline/test_pipeline.py` (create if absent). Parse package.json from the test with pathlib and json. Check that the public chain includes Balagha once after core and excludes the EPUB builder, and that complete invokes both in order. Verify target scripts exist. No real downloads or generated file writes. Follow tests/pipeline/test_pipeline.py with `from pathlib import Path` and plain pytest assertions. Run `uvx pytest@8.4.2 -q tests/pipeline/test_pipeline.py`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Add data:balagha invoking python3 scripts/build_balagha.py and include it after core dependencies in data:all. Preserve existing order. Add data:complete chaining data:all and data:irab. Document EPUB cache location from CACHED_EPUB, acquisition, prerequisites, and outputs in README lines 20 and 47. Explicitly exclude the separate experimental Usul spike from the production rebuild. Check upstream input availability before promising unattended builds. Run `uvx pytest@8.4.2 -q tests/pipeline/test_pipeline.py` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `uvx pytest@8.4.2 -q tests/pipeline/test_pipeline.py` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Check script coverage when a new layer lands. Stop if another mandatory private input prevents the documented public build. Stop and report if the scope must expand or a check still fails after two attempts.
