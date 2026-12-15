import { describe, expect, it } from "vitest";
import {
	examplesPath,
	findPath,
	parseJump,
	parseRoute,
	validVerse,
} from "../../src/lib/route";
import type { Manifest } from "../../src/lib/types";

describe("route: find page", () => {
	it("round-trips an Arabic query with its surah filter", () => {
		const route = parseRoute(`#${findPath({ q: "رَحْمَة", surah: 2 })}`);
		expect(route.page).toBe("find");
		expect(route.find).toEqual({ q: "رَحْمَة", surah: 2 });
	});

	it("keeps characters that mean something in a URL", () => {
		const q = "a&b ? #c+d=e";
		expect(parseRoute(`#${findPath({ q })}`).find?.q).toBe(q);
	});

	it("leaves an out-of-range surah filter unset", () => {
		const route = parseRoute("#/find?q=x&s=115");
		expect(route.find).toEqual({ q: "x", surah: undefined });
	});

	it("opens empty without a query", () => {
		expect(parseRoute("#/find").find).toEqual({
			q: "",
			surah: undefined,
		});
	});
});

describe("route: examples page", () => {
	it("round-trips Buckwalter (case and &), Arabic, and code groups", () => {
		const query = {
			root: "nwS",
			lemma: "{l~a*iY&",
			pos: "N,ADJ",
			form: "IV",
			relation: "subj",
		};
		const route = parseRoute(`#${examplesPath(query)}`);
		expect(route.page).toBe("search");
		expect(route.example).toEqual(query);
		expect(parseRoute(`#${examplesPath({ root: "نزل" })}`).example).toEqual({
			root: "نزل",
		});
	});

	it("keeps empty filters out of the URL, and old bare links still work", () => {
		expect(examplesPath({ root: "", pos: "V" })).toBe("/search?pos=V");
		expect(examplesPath({})).toBe("/search");
		expect(parseRoute("#/search").example).toEqual({});
	});
});

describe("verse destinations", () => {
	const manifest = {
		units: [
			{ n: 1, verses: 7 },
			{ n: 114, verses: 6 },
			{ n: 59, verses: 24 },
		],
	} as Manifest;
	it.each(["1:8", "1:0", "1:1.5", "0:2", "115:1", "114:7"])(
		"rejects %s",
		(value) => {
			expect(parseJump(value, manifest)).toBeNull();
			expect(
				validVerse(manifest, parseRoute(`#/${value.replace(":", "/")}`)),
			).toBe(false);
		},
	);
	it("accepts boundary verses and preserves word links", () => {
		expect(parseJump("١ ؛ ٧", manifest)).toEqual({ sura: 1, verse: 7 });
		expect(parseJump("114:6", manifest)).toEqual({ sura: 114, verse: 6 });
		const route = parseRoute("#/1/7/2?tab=syntax");
		expect(validVerse(manifest, route)).toBe(true);
		expect(route.word).toBe(2);
		expect(route.tab).toBe("syntax");
	});
});
