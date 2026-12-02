import { beforeEach, describe, expect, it } from "vitest";
import {
	clearSearchHistory,
	examplesEntry,
	historyEnabled,
	recordSearch,
	removeSearch,
	type SearchEntry,
	setHistoryEnabled,
	verseSearchEntry,
} from "../../src/lib/searchHistory";

const store = new Map<string, string>();

function saved(): SearchEntry[] {
	return JSON.parse(
		store.get("lenses-search-history") ?? "[]",
	) as SearchEntry[];
}

describe("search history", () => {
	beforeEach(() => {
		store.clear();
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: (key: string) => store.get(key) ?? null,
				setItem: (key: string, value: string) => {
					store.set(key, value);
				},
				removeItem: (key: string) => {
					store.delete(key);
				},
			},
		});
	});

	it("keeps the newest first and counts spelling variants as one search", () => {
		recordSearch(verseSearchEntry("رَحْمَة"));
		recordSearch(verseSearchEntry("Mercy"));
		recordSearch(verseSearchEntry("  رحمة "));
		recordSearch(verseSearchEntry("mercy"));
		expect(saved().map((entry) => entry.label)).toEqual(["mercy", "رحمة"]);
		expect(saved()[1]?.path).toBe("/find?q=%D8%B1%D8%AD%D9%85%D8%A9");
	});

	it("treats hamza seats as one spelling", () => {
		expect(verseSearchEntry("يؤمنون")?.key).toBe(
			verseSearchEntry("يومنون")?.key,
		);
	});

	it("skips verse references, which are jumps rather than searches", () => {
		expect(verseSearchEntry("2:255")).toBeNull();
		expect(verseSearchEntry("   ")).toBeNull();
		recordSearch(verseSearchEntry("2:255"));
		expect(saved()).toEqual([]);
	});

	it("keeps at most 20 searches", () => {
		for (let i = 0; i < 25; i += 1) recordSearch(verseSearchEntry(`word ${i}`));
		expect(saved()).toHaveLength(20);
		expect(saved()[0]?.label).toBe("word 24");
	});

	it("keys Examples searches by their filters", () => {
		const entry = examplesEntry({ root: "نزل", pos: "V" }, "نزل · فعل");
		expect(entry).toMatchObject({
			kind: "examples",
			path: "/search?root=%D9%86%D8%B2%D9%84&pos=V",
			label: "نزل · فعل",
		});
	});

	it("removes one search, or clears one kind or all", () => {
		recordSearch(verseSearchEntry("mercy"));
		recordSearch(verseSearchEntry("light"));
		recordSearch(examplesEntry({ root: "علم" }, "علم"));
		removeSearch(verseSearchEntry("light")?.key ?? "");
		expect(saved().map((entry) => entry.label)).toEqual(["علم", "mercy"]);
		clearSearchHistory("examples");
		expect(saved().map((entry) => entry.label)).toEqual(["mercy"]);
		clearSearchHistory();
		expect(saved()).toEqual([]);
	});

	it("erases and stops saving while turned off", () => {
		recordSearch(verseSearchEntry("mercy"));
		setHistoryEnabled(false);
		expect(historyEnabled()).toBe(false);
		expect(saved()).toEqual([]);
		recordSearch(verseSearchEntry("light"));
		expect(saved()).toEqual([]);
		setHistoryEnabled(true);
		recordSearch(verseSearchEntry("light"));
		expect(saved().map((entry) => entry.label)).toEqual(["light"]);
	});

	it("ignores stored entries that aren't searches", () => {
		store.set(
			"lenses-search-history",
			JSON.stringify([{ nope: 1 }, verseSearchEntry("ok")]),
		);
		recordSearch(verseSearchEntry("new"));
		expect(saved().map((entry) => entry.label)).toEqual(["new"]);
	});
});
