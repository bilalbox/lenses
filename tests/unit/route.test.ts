import { describe, expect, it } from "vitest";
import { examplesPath, findPath, parseRoute } from "../../src/lib/route";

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
