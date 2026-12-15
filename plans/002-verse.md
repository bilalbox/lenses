# 002 Validate verse destinations before saving

Planned at `5353715` on 2026-12-15 · P1 · M effort · LOW risk · correctness · Requires —

## Current state and impact

src/components/VerseScreen.tsx:74–76 calls `onNavigate(Number(match[1]), Number(match[2]))`. src/App.tsx:88–90 saves `rememberVerse(route.sura, route.verse)` without an upper bound. Missing verses leave a skeleton at VerseScreen.tsx:135–140.

## Scope and drift check

Run `git diff --stat 5353715..HEAD -- src/App.tsx src/components/VerseScreen.tsx src/lib/route.ts src/lib/home.ts src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/route.test.ts` in Bash. Compare changed files with the excerpts above. Stop on a mismatch.

Only edit `src/App.tsx src/components/VerseScreen.tsx src/lib/route.ts src/lib/home.ts src/lib/i18n/types.ts src/lib/i18n/locales/{en,ar,id}.ts tests/unit/route.test.ts` plus this plan’s index row. Leave generated datasets, dependencies, quality baselines and all other files alone. Use branch `advisor/002-verse`. Commit one logical change after verification with an imperative title such as “Validate verse destinations before saving”. Do not push or open a PR.

## Test plan and steps

1. Add regression coverage in `tests/unit/route.test.ts` (create if absent). Test 1:7, 1:8, 114:6, zero, decimals, Arabic digits and invalid restored destinations. Assert valid routes retain word and tab and invalid values never reach storage. Test the production decision helper for pending manifest and fallback. Follow tests/unit/layers.test.ts:12–20 with `vi.resetModules()` and `vi.unstubAllGlobals()` for isolated mocks. Use typed fixtures like tests/unit/quizSession.test.ts:18–19. Run `pnpm exec vitest run tests/unit/route.test.ts`. Confirm the regression fails for the expected behavior before the fix, with no unrelated failures.
2. Share jump parsing and validation between both forms. Preserve normalizeDigits and both separators. Match integer sura against manifest.units[].n and bound verse by UnitSummary.verses (src/lib/types.ts:75). Reject invalid input with localized feedback. Delay verse persistence until the manifest confirms validity. Replace invalid saved or direct verse hashes with the known home verse 59:18 once. Distinguish a loaded file missing a valid verse from loading. Preserve nonverse routes and valid word links. Match the typed t.common keys in src/lib/i18n/types.ts and supply English, Arabic and Indonesian strings together. Reuse existing banner and button styles. Run `pnpm exec vitest run tests/unit/route.test.ts` again. All cases must pass.
3. Run the gates below in order. Confirm exit code 0 for each. Update the status in `plans/README.md` unless a reviewer owns the index.

## Commands and done criteria

Use the repository pnpm version and uv. For a fresh checkout run `pnpm install --frozen-lockfile` and expect exit 0.

- [ ] `pnpm gate:fast` reports success including lint, graph, complexity, typecheck and Python checks.
- [ ] `pnpm exec vitest run tests/unit/route.test.ts` passes all new regression assertions.
- [ ] `pnpm test` passes Vitest and pytest.
- [ ] `pnpm build` completes TypeScript and Vite production compilation.
- [ ] `git diff --check` exits 0 and `git status --short` shows only scoped files.

## Stop conditions and maintenance

Preserve results history and valid legacy links. Stop if the manifest cannot establish the fallback. Stop and report if the scope must expand or a check still fails after two attempts.
