import {
	arabicSkeleton,
	hasArabic,
	normalizeArabicSearch,
	normalizeQuery,
	stripDiacritics,
	toBuckwalter,
} from "./arabic";
import { featureLines, relationFamily } from "./glossary";
import type {
	ExampleQuery,
	Features,
	Lexeme,
	VerseRef,
	VerseRow,
	VerseTranslationRow,
	WordIndex,
	WordRow,
} from "./types";

export interface VerseHit {
	sura: number;
	verse: number;
	arabic: string;
	/** Shown under the Arabic: English, or Indonesian in ID mode. */
	translation: string;
}

export interface VerseMatch extends VerseHit {
	/** Found by a `2:58` reference rather than by its text. */
	jump: boolean;
}

export interface VerseSearch {
	hits: VerseMatch[];
	total: number;
}

export interface ExampleHit {
	sura: number;
	verse: number;
	word: number;
	arabic: string;
	pos: string;
	features: string;
	relations: string[];
	root: string;
	rootArabic: string;
	lemma: string;
	lemmaArabic: string;
	gloss: string;
}

/** A `2:58` (or `2؛58`) query: the verse it names, if it is one. */
export function verseJump(query: string): VerseRef | undefined {
	const jump = query.trim().match(/^(\d{1,3})\s*[:\u061b]\s*(\d{1,3})$/);
	if (!jump) return undefined;
	return { sura: Number(jump[1]), verse: Number(jump[2]) };
}

/**
 * Every verse a query finds, best first: the `2:58` jump, then direct matches,
 * then rasm-skeleton matches. A query with Arabic letters searches the Arabic;
 * any other query searches the translation, which is `translations` when given
 * (rows in `rows` order) and the English column of `rows` otherwise.
 */
export function findVerses(
	rows: VerseRow[],
	query: string,
	translations?: VerseTranslationRow[],
): VerseMatch[] {
	const raw = query.trim();
	if (!raw) return [];
	const translationOf = (row: VerseRow, index: number) => {
		const own = translations?.[index];
		return own && own[0] === row[0] && own[1] === row[1] ? own[2] : row[3];
	};
	const match = (row: VerseRow, index: number, jump = false): VerseMatch => ({
		sura: row[0],
		verse: row[1],
		arabic: row[2],
		translation: translationOf(row, index),
		jump,
	});
	const found: VerseMatch[] = [];
	const ref = verseJump(raw);
	const jumpIndex = ref
		? rows.findIndex((row) => row[0] === ref.sura && row[1] === ref.verse)
		: -1;
	const jumpRow = rows[jumpIndex];
	if (jumpRow) found.push(match(jumpRow, jumpIndex, true));
	const needle = normalizeQuery(raw);
	if (needle.length < 2) return found;
	const rest = (index: number) => index !== jumpIndex;
	if (!hasArabic(raw)) {
		rows.forEach((row, index) => {
			if (
				rest(index) &&
				translationOf(row, index).toLowerCase().includes(needle)
			)
				found.push(match(row, index));
		});
		return found;
	}
	const arabicNeedle = normalizeArabicSearch(raw).replace(/\s+/g, " ").trim();
	const skeleton = arabicSkeleton(raw);
	const useSkeleton = skeleton.replace(/\s/g, "").length >= 3;
	const alternates: VerseMatch[] = [];
	rows.forEach((row, index) => {
		if (!rest(index)) return;
		if (arabicNeedle.length >= 2 && row[2].includes(arabicNeedle))
			found.push(match(row, index));
		else if (useSkeleton && arabicSkeleton(row[2]).includes(skeleton))
			alternates.push(match(row, index));
	});
	return found.concat(alternates);
}

export function searchVerses(
	rows: VerseRow[],
	query: string,
	limit = 24,
	translations?: VerseTranslationRow[],
): VerseSearch {
	const all = findVerses(rows, query, translations);
	return { hits: all.slice(0, limit), total: all.length };
}

function sameLexeme(query: string, entry: Lexeme | undefined): boolean {
	if (!query.trim()) return true;
	if (!entry?.b) return false;
	const q = query.trim();
	// Buckwalter is case-sensitive: `nws` is ن و س and `nwS` is ن و ص.
	if (q === entry.b) return true;
	const arabic = stripDiacritics(q);
	if (arabic && stripDiacritics(entry.a) === arabic) return true;
	return hasArabic(q) && toBuckwalter(q) === entry.b;
}

function parseFeatures(text: string): Record<string, string> {
	const out: Record<string, string> = {};
	if (!text) return out;
	for (const part of text.split(" ")) {
		const [key, value] = part.split("=");
		if (key && value) out[key] = value;
	}
	return out;
}

export function searchExamples(
	index: WordIndex,
	query: ExampleQuery,
	limit = 80,
): ExampleHit[] {
	const hits: ExampleHit[] = [];
	for (const row of index.rows) {
		if (!rowMatches(index, row, query)) continue;
		const [
			sura,
			verse,
			word,
			arabic,
			rootIndex,
			lemmaIndex,
			pos,
			,
			features,
			rels,
		] = row;
		const root = index.roots[rootIndex];
		const lemma = index.lemmas[lemmaIndex];
		hits.push({
			sura,
			verse,
			word,
			arabic,
			pos,
			features,
			relations: rels ? rels.split(",") : [],
			root: root?.b ?? "",
			rootArabic: root?.a ?? "",
			lemma: lemma?.b ?? "",
			lemmaArabic: lemma?.a ?? "",
			gloss: lemma?.g ?? "",
		});
		if (hits.length >= limit) break;
	}
	return hits;
}

export function countExamples(index: WordIndex, query: ExampleQuery): number {
	let count = 0;
	for (const row of index.rows) {
		if (rowMatches(index, row, query)) count += 1;
	}
	return count;
}

function rowMatches(
	index: WordIndex,
	row: WordRow,
	query: ExampleQuery,
): boolean {
	const [, , , , rootIndex, lemmaIndex, pos, poses, features, rels] = row;
	if (query.root && !sameLexeme(query.root, index.roots[rootIndex]))
		return false;
	if (query.lemma && !sameLexeme(query.lemma, index.lemmas[lemmaIndex]))
		return false;
	if (query.pos) {
		const wanted = query.pos.split(",");
		const all = poses ? poses.split(",") : [];
		if (!wanted.some((code) => pos === code || all.includes(code)))
			return false;
	}
	if (query.form && parseFeatures(features).form !== query.form) return false;
	if (query.relation) {
		const wanted = query.relation.split(",");
		const all = rels ? rels.split(",") : [];
		if (!wanted.some((code) => all.includes(code))) return false;
	}
	return Boolean(
		query.root || query.lemma || query.pos || query.form || query.relation,
	);
}

export interface ExampleFacets {
	lemmas: Facet[];
	forms: Facet[];
	poses: Facet[];
	relations: Facet[];
}

function bumpFacet(map: Map<string, Facet>, key: string, label = key) {
	if (!key) return;
	const current = map.get(key) ?? { key, label, count: 0 };
	current.count += 1;
	map.set(key, current);
}

export function exampleFacets(
	index: WordIndex,
	query: ExampleQuery,
): ExampleFacets {
	const lemmas = new Map<string, Facet>();
	const forms = new Map<string, Facet>();
	const poses = new Map<string, Facet>();
	const relations = new Map<string, Facet>();
	for (const row of index.rows) {
		if (!rowMatches(index, row, query)) continue;
		const lemma = index.lemmas[row[5]];
		const lemmaKey = lemma?.b || "";
		if (lemmaKey) bumpFacet(lemmas, lemmaKey, lemma?.a || lemmaKey);
		const form = parseFeatures(row[8]).form;
		if (form) bumpFacet(forms, form);
		if (row[6]) bumpFacet(poses, row[6]);
		if (row[9]) {
			const seen = new Set<string>();
			for (const rel of row[9].split(",")) {
				if (!rel || seen.has(rel) || relationFamily(rel) === "particle")
					continue;
				seen.add(rel);
				bumpFacet(relations, rel);
			}
		}
	}
	const byCount = (a: Facet, b: Facet) => b.count - a.count;
	return {
		lemmas: [...lemmas.values()].sort(byCount).slice(0, 6),
		forms: [...forms.values()].sort(byCount),
		poses: [...poses.values()].sort(byCount).slice(0, 6),
		relations: [...relations.values()].sort(byCount).slice(0, 6),
	};
}

export interface Facet {
	key: string;
	label: string;
	count: number;
}

export function featureSummary(features: string): string {
	const parsed = parseFeatures(features);
	const shaped: Features = {
		form: parsed.form,
		asp: parsed.asp,
		voice: parsed.voice,
		mood: parsed.mood,
		per: parsed.per ? Number(parsed.per) : undefined,
		gen: parsed.gen,
		num: parsed.num,
		case: parsed.case,
		state: parsed.state,
		deriv: parsed.deriv,
		sp: parsed.sp,
	};
	return featureLines(shaped)
		.map((line) => line.name)
		.join(" · ");
}
