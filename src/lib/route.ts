import { getOpeningVerse, openingPath } from "./home";
import { normalizeDigits } from "./i18n/format";
import type {
	ExampleQuery,
	FindQuery,
	Manifest,
	Route,
	VerseRef,
} from "./types";

const SIMPLE_PAGES = new Set([
	"quiz",
	"search",
	"find",
	"surahs",
	"sources",
] as const);

type SimplePage = "quiz" | "search" | "find" | "surahs" | "sources";

const EXAMPLE_FIELDS = ["root", "lemma", "pos", "form", "relation"] as const;

/** `#/search?root=نزل&pos=V&form=IV`; empty filters stay out of the URL. */
export function examplesPath(query: Partial<ExampleQuery> = {}): string {
	const params = new URLSearchParams();
	for (const field of EXAMPLE_FIELDS) {
		const value = query[field];
		if (value) params.set(field, value);
	}
	const qs = params.toString();
	return qs ? `/search?${qs}` : "/search";
}

function parseExampleQuery(params: URLSearchParams): Partial<ExampleQuery> {
	const query: Partial<ExampleQuery> = {};
	for (const field of EXAMPLE_FIELDS) {
		const value = params.get(field);
		if (value) query[field] = value;
	}
	return query;
}

/** `#/find?q=رحمة&s=2`; only the query is required. */
export function findPath(find: FindQuery): string {
	const params = new URLSearchParams({ q: find.q });
	if (find.surah) params.set("s", String(find.surah));
	return `/find?${params.toString()}`;
}

function parseFindQuery(params: URLSearchParams): FindQuery {
	const surah = Number(params.get("s"));
	return {
		q: params.get("q") ?? "",
		surah: surah >= 1 && surah <= 114 ? surah : undefined,
	};
}

function parseTab(params: URLSearchParams): string | undefined {
	const explicit = params.get("tab") ?? params.get("lens");
	if (explicit) return explicit;
	// Legacy flag params (`?asbab=1`) predate `tab=`.
	for (const legacy of ["mutashabih", "asbab", "usul"]) {
		if (params.has(legacy)) return legacy;
	}
	return undefined;
}

/** `2:58` ↔ `{ sura: 2, verse: 58 }`; the format of the `target` query param. */
export function verseRefParam(ref: VerseRef): string {
	return `${ref.sura}:${ref.verse}`;
}

function parseVerseRef(value: string | null): VerseRef | undefined {
	const match = value?.trim().match(/^(\d{1,3}):(\d{1,3})$/);
	if (!match) return undefined;
	const sura = Number(match[1]);
	const verse = Number(match[2]);
	if (sura < 1 || sura > 114 || verse < 1) return undefined;
	return { sura, verse };
}

/** Pages that were removed; their old links open the same surah and verse in the reader. */
const RETIRED_PAGES = new Set([
	"rhetoric",
	"balagha",
	"munasabat",
	"munasabaat",
	"structure",
]);

/** The reader path an old link to a removed page should show instead, if it is one. */
export function retiredPageRedirect(hash: string): string | null {
	const head = hash.replace(/^#\/?/, "").split(/[/?]/)[0] ?? "";
	if (!RETIRED_PAGES.has(head)) return null;
	const route = parseRoute(hash);
	return `/${route.sura}/${route.verse}`;
}

function retiredPageRoute(parts: string[], fallback: VerseRef): Route | null {
	if (!parts[0] || !RETIRED_PAGES.has(parts[0])) return null;
	const sura = Number(parts[1]);
	if (!sura || sura < 1 || sura > 114) return { page: "verse", ...fallback };
	return { page: "verse", sura, verse: Number(parts[2]) || 1 };
}

export function parseRoute(hash: string): Route {
	const fallback = getOpeningVerse();
	const queryIndex = hash.indexOf("?");
	const queryString = queryIndex >= 0 ? hash.slice(queryIndex + 1) : "";
	const cleanHash =
		(queryIndex >= 0 ? hash.slice(0, queryIndex) : hash).replace(/^#/, "") ||
		openingPath();
	const parts = cleanHash.split("/").filter(Boolean);
	const params = new URLSearchParams(queryString);
	const tab = parseTab(params);
	const target = parseVerseRef(
		params.get("target") ?? params.get("counterpart"),
	);
	const head = parts[0];

	if (head && (SIMPLE_PAGES as Set<string>).has(head)) {
		const route: Route = { page: head as SimplePage, ...fallback, tab, target };
		if (head === "find") route.find = parseFindQuery(params);
		if (head === "search") route.example = parseExampleQuery(params);
		return route;
	}

	const retired = retiredPageRoute(parts, fallback);
	if (retired) return retired;

	const sura = Number(parts[0]);
	const verse = Number(parts[1]);
	const word = parts[2] ? Number(parts[2]) : undefined;
	if (!parts[1]) return { page: "verse", ...fallback, tab, target };
	return { page: "verse", sura, verse, word, tab, target };
}

export function validVerse(manifest: Manifest, { sura, verse }: VerseRef) {
	const unit = manifest.units.find((u) => u.n === sura);
	return (
		!!unit && Number.isInteger(verse) && verse >= 1 && verse <= unit.verses
	);
}

export function parseJump(value: string, manifest: Manifest) {
	const match = normalizeDigits(value)
		.trim()
		.match(/^(\d{1,3})\s*[:؛]\s*(\d{1,3})$/);
	if (!match) return null;
	const ref = { sura: Number(match[1]), verse: Number(match[2]) };
	return validVerse(manifest, ref) ? ref : null;
}

export function readJump(
	form: HTMLFormElement,
	manifest: Manifest,
	message: string,
) {
	const input = form.elements.namedItem("jump");
	if (!(input instanceof HTMLInputElement)) return null;
	const ref = parseJump(input.value, manifest);
	input.setCustomValidity(ref ? "" : message);
	if (!ref) input.reportValidity();
	return ref;
}
