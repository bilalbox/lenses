import type { VerseRef } from "./types";

/** First-visit opening verse. Al-Hashr 59:18 — look ahead at what one has sent forth. */
export const homeVerse = { sura: 59, verse: 18 } as const;

const LAST_VERSE_KEY = "lenses-last-verse";
const LAST_PATH_KEY = "lenses-last-path";
const MAX_PATH_LENGTH = 512;
const QUIZ_LENSES = new Set(["irab", "sarf", "mutashabih", "usul"]);
const SEARCH_FIELDS = ["root", "lemma", "pos", "form", "relation"] as const;

function normalizeSearchPath(queryString: string): string {
	const input = new URLSearchParams(queryString);
	const output = new URLSearchParams();
	for (const field of SEARCH_FIELDS) {
		const value = input.get(field);
		if (value) output.set(field, value);
	}
	const qs = output.toString();
	return qs ? `/search?${qs}` : "/search";
}

function normalizeQuizPath(queryString: string): string {
	const params = new URLSearchParams(queryString);
	const lens = params.get("lens") ?? params.get("tab");
	return lens && QUIZ_LENSES.has(lens) ? `/quiz?lens=${lens}` : "/quiz";
}

function normalizeRememberedPath(raw: string): string | null {
	const cleaned = raw.trim().replace(/^#/, "");
	if (!cleaned.startsWith("/") || cleaned.length > MAX_PATH_LENGTH) return null;

	const qIndex = cleaned.indexOf("?");
	const pathname = qIndex >= 0 ? cleaned.slice(0, qIndex) : cleaned;
	const queryString = qIndex >= 0 ? cleaned.slice(qIndex + 1) : "";

	if (pathname === "/surahs") return "/surahs";
	if (pathname === "/quiz") return normalizeQuizPath(queryString);
	if (pathname === "/search") return normalizeSearchPath(queryString);

	const verseMatch = pathname.match(/^\/(\d{1,3})\/(\d{1,3})(?:\/\d{1,3})?$/);
	if (verseMatch) {
		const sura = Number(verseMatch[1]);
		const verse = Number(verseMatch[2]);
		if (sura >= 1 && sura <= 114 && verse >= 1) return `/${sura}/${verse}`;
	}
	return null;
}

/** Last viewed verse when present; otherwise the first-visit default (59:18). */
export function getOpeningVerse(): VerseRef {
	try {
		const raw = localStorage.getItem(LAST_VERSE_KEY);
		if (raw) {
			const match = raw.trim().match(/^(\d{1,3}):(\d{1,3})$/);
			if (match) {
				const sura = Number(match[1]);
				const verse = Number(match[2]);
				if (sura >= 1 && sura <= 114 && verse >= 1) return { sura, verse };
			}
		}
	} catch {
		// localStorage may fail in private browsing mode
	}
	return { sura: homeVerse.sura, verse: homeVerse.verse };
}

export function openingPath(): string {
	const { sura, verse } = getOpeningVerse();
	return `/${sura}/${verse}`;
}

export function rememberVerse(sura: number, verse: number) {
	if (sura < 1 || sura > 114 || verse < 1) return;
	try {
		localStorage.setItem(LAST_VERSE_KEY, `${sura}:${verse}`);
	} catch {
		// localStorage may fail in private browsing mode
	}
}

export function rememberPath(path: string): void {
	const normalized = normalizeRememberedPath(path);
	if (!normalized) return;
	try {
		localStorage.setItem(LAST_PATH_KEY, normalized);
	} catch {
		// localStorage may fail in private browsing mode
	}
}

export function resumePath(): string {
	try {
		const raw = localStorage.getItem(LAST_PATH_KEY);
		if (raw) {
			const normalized = normalizeRememberedPath(raw);
			if (normalized) return normalized;
		}
	} catch {
		// localStorage may fail in private browsing mode
	}
	return openingPath();
}
