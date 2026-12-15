/**
 * The quiz's question pools: the precomputed grammar bank hydrated against the
 * quiz surahs (curated first, the rest in the background), and the mutashabih
 * bank. Loading more surahs only appends, so pool indices stay put.
 */
import { useEffect, useMemo, useState } from "react";
import { buildBalaghaPool } from "../../lib/balaghaQuiz";
import { loadLayer, useLayer } from "../../lib/layers";
import { toMutashabihQuestions } from "../../lib/mutashabihQuiz";
import {
	CURATED_SURAHS,
	EXTENDED_QUIZ_SURAHS,
	hydrateQuizPools,
	type QuizPools,
	type UsulQuestion,
} from "../../lib/quizBank";
import { QUIZ_ROLES, type QuizLens } from "../../lib/quizCatalog";
import type { Manifest, SurahFile } from "../../lib/types";

export async function loadSurahs(numbers: readonly number[]) {
	const files = await Promise.all(
		numbers.map((n) => loadLayer("surah", n).catch(() => null)),
	);
	return files.filter((file): file is SurahFile => file !== null);
}

function useSurahs(attempt: number) {
	const [batches, setBatches] = useState<SurahFile[][]>([]);
	const [finished, setFinished] = useState(-1);
	useEffect(() => {
		let cancelled = false;
		async function collect() {
			for (const numbers of [CURATED_SURAHS, EXTENDED_QUIZ_SURAHS]) {
				const files = await loadSurahs(numbers);
				if (cancelled) return;
				setBatches((prev) => {
					const seen = new Set(prev.flat().map((file) => file.n));
					const added = files.filter((file) => !seen.has(file.n));
					return added.length ? [...prev, added] : prev;
				});
			}
			setFinished(attempt);
		}
		void collect();
		return () => {
			cancelled = true;
		};
	}, [attempt]);
	return { batches, pending: attempt !== finished };
}

export function poolStatus(count: number, pending: boolean, failed: boolean) {
	if (count) return "ready";
	if (pending) return "loading";
	return failed ? "failed" : "empty";
}

const SURAH_COUNT = new Set([...CURATED_SURAHS, ...EXTENDED_QUIZ_SURAHS]).size;
const OFFERED_ROLES = new Set(QUIZ_ROLES.map((role) => role.code));

export function useQuizPools(
	manifest: Manifest,
	usulEnabled = false,
	balaghaEnabled = false,
) {
	const [attempt, setAttempt] = useState(0);
	const { batches, pending } = useSurahs(attempt);
	const loadedFiles = useMemo(() => batches.flat(), [batches]);
	const grammar = useLayer("quizBank", { attempt });
	const mutashabih = useLayer("mutashabihQuiz", { attempt });
	const balagha = useLayer("balaghaQuiz", { attempt, enabled: balaghaEnabled });
	const usul = useLayer("usul", 2, { attempt, enabled: usulEnabled });
	const { data: surah2 } = useLayer("surah", 2, {
		attempt,
		enabled: usulEnabled,
	});
	const mutashabihBank = mutashabih.data;
	const balaghaBank = balagha.data;
	const usulBank = usul.data?.shawahid;
	// Hydrate each new batch separately so a retry cannot shift an active question.
	const grammarPools = useMemo(() => {
		const bank = grammar.data;
		const groups = bank
			? batches.map((files) => hydrateQuizPools(bank, files))
			: [];
		return {
			irab: groups.flatMap((g) => g.irab),
			sarf: groups.flatMap((g) => g.sarf),
		};
	}, [grammar.data, batches]);
	const usulPool = useMemo<UsulQuestion[]>(() => {
		if (!usulBank) return [];
		return usulBank.map((s) => {
			const verse = surah2?.verses.find((v) => v.v === s.ayahNumber) ?? {
				v: s.ayahNumber,
				ar: s.shahidPhraseAr,
				en: "",
				w: [],
			};
			return {
				id: s.id,
				sura: 2,
				suraName: surah2?.name ?? "البقرة",
				suraPhonetic: surah2?.phonetic ?? "Al-Baqarah",
				verse,
				shahid: s,
			};
		});
	}, [usulBank, surah2]);

	const balaghaPool = useMemo(
		() =>
			balaghaBank ? buildBalaghaPool(balaghaBank, manifest, loadedFiles) : [],
		[balaghaBank, manifest, loadedFiles],
	);

	const pools = useMemo<QuizPools>(() => {
		return {
			...grammarPools,
			irab: grammarPools.irab.filter((q) => OFFERED_ROLES.has(q.relation)),
			mutashabih: mutashabihBank
				? toMutashabihQuestions(mutashabihBank, manifest.units)
				: [],
			usul: usulPool,
			balagha: balaghaPool,
		};
	}, [grammarPools, mutashabihBank, manifest.units, usulPool, balaghaPool]);

	const incomplete = loadedFiles.length < SURAH_COUNT;
	function status(lens: QuizLens) {
		const count = pools[lens]?.length ?? 0;
		if (lens === "irab" || lens === "sarf") {
			return poolStatus(
				count,
				grammar.loading || (!!grammar.data && pending),
				!!grammar.error || incomplete,
			);
		}
		const bank = { mutashabih, balagha, usul }[lens];
		return poolStatus(count, bank.loading, !!bank.error);
	}
	return { pools, status, retry: () => setAttempt((n) => n + 1) };
}
