import type {
	BalaghaQuizFile,
	MapPillarsQuizItem,
	SpotQarinahQuizItem,
} from "./balaghaTypes";
import { seededShuffle } from "./quizEngine";
import type { Manifest, SurahFile, Verse } from "./types";

export interface BalaghaQuestion {
	id: string;
	sura: number;
	suraName: string;
	suraPhonetic: string;
	verse: Verse;
	item: SpotQarinahQuizItem | MapPillarsQuizItem;
}

export interface StepChoice {
	code: string;
	ar: string;
}

const FALLBACK_METAPHOR_TYPES = [
	"اِسْتِعَارَةٌ تَصْرِيحِيَّةٌ أَصْلِيَّةٌ",
	"اِسْتِعَارَةٌ مَكْنِيَّةٌ تَبَعِيَّةٌ",
	"اِسْتِعَارَةٌ تَمْثِيلِيَّةٌ",
	"تَشْبِيهٌ بَلِيغٌ",
];

const FALLBACK_SIMILE_TYPES = [
	"تَشْبِيهٌ مُرْسَلٌ مُفَصَّلٌ",
	"تَشْبِيهٌ تَمْثِيلِيٌّ مُرْسَلٌ",
	"تَشْبِيهٌ بَلِيغٌ",
	"تَشْبِيهٌ مُؤَكَّدٌ مُجْمَلٌ",
];

const FALLBACK_DOMAINS = [
	"LIGHT → GUIDANCE",
	"PATH → MORAL CONDUCT",
	"COMMERCE → MORAL CHOICE",
	"DISEASE → HYPOCRISY",
	"DARKNESS → MISGUIDANCE",
	"WATER → REVELATION",
];

export function spotMetaphorTypeAnswer(item: SpotQarinahQuizItem): string {
	return item.mainType || `${item.metType} (${item.origin})`;
}

export function spotDomainAnswer(item: SpotQarinahQuizItem): string {
	if (item.domains?.source && item.domains?.target) {
		return `${item.domains.source} → ${item.domains.target}`;
	}
	return item.origin || "Primary";
}

export function buildBalaghaPool(
	bank: BalaghaQuizFile,
	manifest: Manifest,
	surahFiles: SurahFile[],
): BalaghaQuestion[] {
	const surahMeta = new Map(manifest.units.map((u) => [u.n, u]));
	const verseLookup = new Map<string, Verse>();
	for (const sf of surahFiles) {
		for (const v of sf.verses) {
			verseLookup.set(`${sf.n}:${v.v}`, v);
		}
	}

	const all: (SpotQarinahQuizItem | MapPillarsQuizItem)[] = [];
	const maxLen = Math.max(bank.spotQarinah.length, bank.mapPillars.length);
	// Interleave Spot-the-Qarinah and Map-the-Pillars items
	for (let i = 0; i < maxLen; i++) {
		const sq = bank.spotQarinah[i];
		if (sq) all.push(sq);
		const mp = bank.mapPillars[i];
		if (mp) all.push(mp);
	}

	return all.map((item) => {
		const meta = surahMeta.get(item.s);
		const existing = verseLookup.get(`${item.s}:${item.v}`);
		return {
			id: item.id,
			sura: item.s,
			suraName: meta?.name ?? String(item.s),
			suraPhonetic: meta?.phonetic ?? `Surah ${item.s}`,
			verse: existing ?? {
				v: item.v,
				ar: item.mode === "spot_qarinah" ? item.metSpan : item.segment,
				en: "",
				w: [],
			},
			item,
		};
	});
}

export function makeTypeChoices(
	q: BalaghaQuestion,
	pool: BalaghaQuestion[],
): StepChoice[] {
	const correct =
		q.item.mode === "spot_qarinah"
			? spotMetaphorTypeAnswer(q.item)
			: q.item.mainType;
	const fallbacks =
		q.item.mode === "map_pillars" && q.item.kind === "simile"
			? FALLBACK_SIMILE_TYPES
			: FALLBACK_METAPHOR_TYPES;

	const distractors: string[] = [];
	for (const cand of pool) {
		if (cand.id === q.id) continue;
		const val =
			cand.item.mode === "spot_qarinah"
				? spotMetaphorTypeAnswer(cand.item)
				: cand.item.mainType;
		if (val && val !== correct && !distractors.includes(val)) {
			distractors.push(val);
			if (distractors.length >= 3) break;
		}
	}
	for (const fb of fallbacks) {
		if (distractors.length >= 3) break;
		if (fb !== correct && !distractors.includes(fb)) distractors.push(fb);
	}

	return seededShuffle([correct, ...distractors.slice(0, 3)], q.id).map(
		(val) => ({ code: val, ar: val }),
	);
}

export function makeDomainChoices(
	item: SpotQarinahQuizItem,
	pool: BalaghaQuestion[],
): StepChoice[] {
	const correct = spotDomainAnswer(item);
	const distractors: string[] = [];
	for (const cand of pool) {
		if (cand.item.mode !== "spot_qarinah" || cand.id === item.id) continue;
		const val = spotDomainAnswer(cand.item);
		if (val && val !== correct && !distractors.includes(val)) {
			distractors.push(val);
			if (distractors.length >= 3) break;
		}
	}
	for (const fb of FALLBACK_DOMAINS) {
		if (distractors.length >= 3) break;
		if (fb !== correct && !distractors.includes(fb)) distractors.push(fb);
	}
	return seededShuffle(
		[correct, ...distractors.slice(0, 3)],
		`${item.id}-dom`,
	).map((val) => ({ code: val, ar: val }));
}

export function makePillarChoices(
	item: MapPillarsQuizItem,
	field: "subject" | "image" | "ground",
	pool: BalaghaQuestion[],
): StepChoice[] {
	const correct = item.pillars[field];
	// Include the verse's own other pillars as strong conceptual distractors,
	// plus one from another verse so there are always 4 distinct options.
	const candidates: string[] = [];
	for (const k of ["subject", "image", "tool", "ground"] as const) {
		if (k === field) continue;
		const val = item.pillars[k];
		if (val && val !== correct && !candidates.includes(val)) {
			candidates.push(val);
		}
	}
	for (const cand of pool) {
		if (candidates.length >= 3) break;
		if (cand.item.mode !== "map_pillars" || cand.id === item.id) continue;
		const val = cand.item.pillars[field];
		if (val && val !== correct && !candidates.includes(val)) {
			candidates.push(val);
		}
	}
	return seededShuffle(
		[correct, ...candidates.slice(0, 3)],
		`${item.id}-${field}`,
	).map((val) => ({ code: val, ar: val }));
}
