import { normalizeArabicSearch, normalizeQuery } from "./arabic";
import { examplesPath, findPath } from "./route";
import { verseJump } from "./search";
import type { ExampleQuery } from "./types";

/** Recent searches, newest first, on this device only (localStorage). */
export const HISTORY_KEY = "lenses-search-history";
/** Set while the reader has turned history off. */
export const OFF_KEY = "lenses-search-history-off";
const MAX_ENTRIES = 20;

export type SearchKind = "find" | "examples";

export interface SearchEntry {
	kind: SearchKind;
	/** Two searches with the same key are the same search; the newer one wins. */
	key: string;
	/** The hash path that reopens the search, e.g. `/find?q=…`. */
	path: string;
	/** What the list shows: the query text, or the Examples filters by name. */
	label: string;
	at: number;
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedEntries: SearchEntry[] = [];

function readRaw(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function isEntry(value: unknown): value is SearchEntry {
	const entry = value as Partial<SearchEntry> | null;
	return (
		(entry?.kind === "find" || entry?.kind === "examples") &&
		typeof entry.key === "string" &&
		typeof entry.path === "string" &&
		typeof entry.label === "string" &&
		typeof entry.at === "number"
	);
}

/** The stored list, parsed once per change so React sees a stable array. */
export function savedSearches(): SearchEntry[] {
	const raw = readRaw(HISTORY_KEY);
	if (raw === cachedRaw) return cachedEntries;
	cachedRaw = raw;
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		cachedEntries = Array.isArray(parsed) ? parsed.filter(isEntry) : [];
	} catch {
		cachedEntries = [];
	}
	return cachedEntries;
}

function write(next: SearchEntry[]) {
	try {
		if (next.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
		else localStorage.removeItem(HISTORY_KEY);
	} catch {
		// Storage full or blocked: history just doesn't persist.
	}
	notify();
}

function notify() {
	for (const listener of listeners) listener();
}

/** Calls `listener` whenever this tab changes the history or its setting. */
export function onHistoryChange(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function historyEnabled(): boolean {
	return readRaw(OFF_KEY) !== "1";
}

/** Saves a search the reader committed to (submitted, or opened a result from). */
export function recordSearch(entry: Omit<SearchEntry, "at"> | null) {
	if (!entry || !historyEnabled() || !entry.label.trim()) return;
	const rest = savedSearches().filter((item) => item.key !== entry.key);
	write([{ ...entry, at: Date.now() }, ...rest].slice(0, MAX_ENTRIES));
}

export function removeSearch(key: string) {
	write(savedSearches().filter((item) => item.key !== key));
}

/** Erases every saved search, or only those of one kind. */
export function clearSearchHistory(kind?: SearchKind) {
	write(kind ? savedSearches().filter((item) => item.kind !== kind) : []);
}

/**
 * A verse text search, keyed so spelling variants of one query (case,
 * tashkeel, hamza seats, spacing) count as one. A bare `2:58` is a jump to a
 * verse rather than a search, so it isn't kept.
 */
export function verseSearchEntry(q: string): Omit<SearchEntry, "at"> | null {
	const text = q.trim().replace(/\s+/g, " ");
	if (!text || verseJump(text)) return null;
	return {
		kind: "find",
		key: `find:${normalizeArabicSearch(normalizeQuery(text))}`,
		path: findPath({ q: text }),
		label: text,
	};
}

export function examplesEntry(
	query: Partial<ExampleQuery>,
	label: string,
): Omit<SearchEntry, "at"> {
	const path = examplesPath(query);
	return { kind: "examples", key: `examples:${path}`, path, label };
}

/** Turning history off also erases it: nothing stays behind that the reader can't see. */
export function setHistoryEnabled(on: boolean) {
	try {
		if (on) localStorage.removeItem(OFF_KEY);
		else localStorage.setItem(OFF_KEY, "1");
	} catch {
		// Without storage there is no history to keep or erase.
	}
	if (on) notify();
	else clearSearchHistory();
}
