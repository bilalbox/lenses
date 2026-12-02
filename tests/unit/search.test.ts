import { describe, expect, it } from "vitest";
import {
	countExamples,
	exampleFacets,
	featureSummary,
	findVerses,
	searchExamples,
	searchVerses,
	verseJump,
} from "../../src/lib/search";
import type {
	ExampleQuery,
	VerseRow,
	VerseTranslationRow,
	WordIndex,
} from "../../src/lib/types";

describe("search: searchVerses", () => {
	const mockVerses: VerseRow[] = [
		[
			1,
			1,
			"بسم الله الرحمن الرحيم",
			"In the name of Allah, the Entirely Merciful, the Especially Merciful.",
		],
		[
			1,
			2,
			"الحمد لله رب العلمين",
			"All praise is due to Allah, Lord of the worlds.",
		],
		[
			59,
			18,
			"يأيها الذين ءامنوا اتقوا الله ولتنظر نفس ما قدمت لغد",
			"O you who have believed, fear Allah. And let every soul look to what it has put forth for tomorrow.",
		],
	];

	it("returns empty results for whitespace or empty query", () => {
		expect(searchVerses(mockVerses, "")).toEqual({ hits: [], total: 0 });
		expect(searchVerses(mockVerses, "   ")).toEqual({ hits: [], total: 0 });
	});

	it("jumps directly to chapter:verse when formatted with colon", () => {
		const res = searchVerses(mockVerses, "59:18");
		expect(res.hits).toHaveLength(1);
		expect(res.hits[0]?.sura).toBe(59);
		expect(res.hits[0]?.verse).toBe(18);
		expect(res.total).toBe(1);
	});

	it("supports Arabic semicolon (؛) in chapter:verse jumps", () => {
		const res = searchVerses(mockVerses, "1؛2");
		expect(res.hits).toHaveLength(1);
		expect(res.hits[0]?.sura).toBe(1);
		expect(res.hits[0]?.verse).toBe(2);
	});

	it("searches English tafsir text case-insensitively", () => {
		const res = searchVerses(mockVerses, "fear allah");
		expect(res.hits).toHaveLength(1);
		expect(res.hits[0]?.sura).toBe(59);
		expect(res.hits[0]?.verse).toBe(18);
	});

	it("searches Arabic text whether query includes diacritics or not", () => {
		// Bare letters without tashkeel
		const bareRes = searchVerses(mockVerses, "الحمد");
		expect(bareRes.hits).toHaveLength(1);
		expect(bareRes.hits[0]?.sura).toBe(1);
		expect(bareRes.hits[0]?.verse).toBe(2);

		// Query WITH diacritics/tashkeel matches normalized verse row
		const tashkeelRes = searchVerses(mockVerses, "ٱلْحَمْدُ");
		expect(tashkeelRes.hits).toHaveLength(1);
		expect(tashkeelRes.hits[0]?.sura).toBe(1);
		expect(tashkeelRes.hits[0]?.verse).toBe(2);
	});

	it("deduplicates exact jump results from keyword search", () => {
		// "1:1" jumps to 1:1, and "1:1" is not re-added
		const res = searchVerses(mockVerses, "1:1");
		expect(res.hits).toHaveLength(1);
		expect(res.total).toBe(1);
	});

	it("respects the limit parameter and tracks total matches", () => {
		// "Allah" appears in all 3 verses
		const res = searchVerses(mockVerses, "Allah", 2);
		expect(res.hits).toHaveLength(2);
		expect(res.total).toBe(3);
	});

	it("matches alternate Imlaei spellings against Uthmani rasm (e.g. قانتات for قنتت in 4:34)", () => {
		const uthmaniVerses: VerseRow[] = [
			[
				4,
				34,
				"الرجال قومون علي النساء بما فضل الله بعضهم علي بعض وبما انفقوا من امولهم فالصلحت قنتت حفظت للغيب بما حفظ الله",
				"Men are responsible for women...",
			],
			[
				2,
				3,
				"الذين يومنون بالغيب ويقيمون الصلوه ومما رزقنهم ينفقون",
				"Who believe in the unseen and establish prayer...",
			],
		];

		for (const q of [
			"قانتات",
			"قنتت",
			"قوامون",
			"حافظات",
			"أموالهم",
			"فالصالحات",
		]) {
			const res = searchVerses(uthmaniVerses, q);
			expect(
				res.hits.map((h) => `${h.sura}:${h.verse}`),
				q,
			).toEqual(["4:34"]);
		}

		for (const q of ["يؤمنون", "الصلاة", "الصلوة"]) {
			const res = searchVerses(uthmaniVerses, q);
			expect(
				res.hits.map((h) => `${h.sura}:${h.verse}`),
				q,
			).toEqual(["2:3"]);
		}

		// Standalone hamza normalization (آمنوا matches ءامنوا)
		const amanuRes = searchVerses(mockVerses, "آمنوا");
		expect(amanuRes.hits.map((h) => `${h.sura}:${h.verse}`)).toEqual(["59:18"]);
	});

	it("does not over-match short two-consonant words via skeleton fallback", () => {
		const verses: VerseRow[] = [
			[112, 1, "قل هو الله احد", "Say: He is Allah, One."],
			[
				2,
				30,
				"واذ قال ربك للملايكه",
				"And when your Lord said to the angels...",
			],
		];
		const res = searchVerses(verses, "قال");
		expect(res.hits.map((h) => `${h.sura}:${h.verse}`)).toEqual(["2:30"]);
		expect(res.total).toBe(1);
	});
});

describe("search: findVerses", () => {
	const rows: VerseRow[] = [
		[1, 1, "بسم الله الرحمن الرحيم", "In the name of Allah, the Merciful."],
		[1, 3, "الرحمن الرحيم", "The Entirely Merciful."],
		[2, 1, "الم", "Alif, Lam, Meem."],
	];

	it("searches the Arabic for Arabic queries and the translation for Latin ones", () => {
		expect(
			findVerses(rows, "الرحمن").map((h) => `${h.sura}:${h.verse}`),
		).toEqual(["1:1", "1:3"]);
		expect(findVerses(rows, "merciful").map((h) => h.translation)).toEqual([
			"In the name of Allah, the Merciful.",
			"The Entirely Merciful.",
		]);
	});

	it("searches and shows a given translation instead of the English", () => {
		const indonesian: VerseTranslationRow[] = [
			[1, 1, "Dengan nama Allah Yang Maha Pengasih."],
			[1, 3, "Yang Maha Pengasih lagi Maha Penyayang."],
			[2, 1, "Alif Lām Mīm."],
		];
		const hits = findVerses(rows, "penyayang", indonesian);
		expect(hits.map((h) => [`${h.sura}:${h.verse}`, h.translation])).toEqual([
			["1:3", "Yang Maha Pengasih lagi Maha Penyayang."],
		]);
		expect(findVerses(rows, "merciful", indonesian)).toEqual([]);
		// Arabic queries still search the Arabic, and show the given translation.
		expect(findVerses(rows, "الم", indonesian)[0]?.translation).toBe(
			"Alif Lām Mīm.",
		);
	});

	it("falls back to the English when a translation row is out of step", () => {
		const shifted: VerseTranslationRow[] = [[9, 9, "salah"]];
		expect(findVerses(rows, "merciful", shifted)[0]?.translation).toBe(
			"In the name of Allah, the Merciful.",
		);
	});

	it("puts a verse-reference jump first", () => {
		const [first] = findVerses(rows, "2:1");
		expect(first).toMatchObject({ sura: 2, verse: 1, jump: true });
	});

	it("recognizes verse references", () => {
		expect(verseJump(" 2 : 255 ")).toEqual({ sura: 2, verse: 255 });
		expect(verseJump("2؛255")).toEqual({ sura: 2, verse: 255 });
		expect(verseJump("2:255 light")).toBeUndefined();
	});
});

describe("search: searchExamples & countExamples", () => {
	const mockIndex: WordIndex = {
		roots: [
			{ a: "سمو", b: "smw" },
			{ a: "اله", b: "Alh" },
			{ a: "رحم", b: "rHm" },
		],
		lemmas: [
			{ a: "ٱسْم", b: "{som", g: "name" },
			{ a: "ٱللَّه", b: "All~ah", g: "Allah" },
			{ a: "رَحْمَٰن", b: "raHoma`n", g: "Most Gracious" },
			{ a: "رَحِيم", b: "raHiym", g: "Most Merciful" },
		],
		rows: [
			// sura, verse, word, arabic, rootIdx, lemmaIdx, pos, poses, features, rels
			[1, 1, 1, "بِسْمِ", 0, 0, "N", "P,N", "GEN", "gen"],
			[1, 1, 2, "ٱللَّهِ", 1, 1, "PN", "PN", "GEN", "poss"],
			[1, 1, 3, "ٱلرَّحْمَٰنِ", 2, 2, "ADJ", "ADJ", "GEN", "adj"],
			[1, 1, 4, "ٱلرَّحِيمِ", 2, 3, "ADJ", "ADJ", "GEN", "adj"],
		],
	};

	const baseQuery: ExampleQuery = {
		root: "",
		lemma: "",
		pos: "",
		form: "",
		relation: "",
	};

	it("filters examples by root (Arabic or Buckwalter)", () => {
		// Query root with Arabic letters
		const arabicHits = searchExamples(mockIndex, {
			...baseQuery,
			root: "رحم",
		});
		expect(arabicHits).toHaveLength(2);
		expect(arabicHits[0]?.arabic).toBe("ٱلرَّحْمَٰنِ");
		expect(arabicHits[1]?.arabic).toBe("ٱلرَّحِيمِ");

		// Query root with Buckwalter
		const bwHits = searchExamples(mockIndex, { ...baseQuery, root: "rHm" });
		expect(bwHits).toHaveLength(2);
	});

	it("tells Buckwalter roots apart by case (s is س, S is ص)", () => {
		const index: WordIndex = {
			roots: [
				{ a: "نوس", b: "nws" },
				{ a: "نوص", b: "nwS" },
			],
			lemmas: [
				{ a: "نَّاس", b: "n~aAs" },
				{ a: "مَنَاص", b: "manaAS" },
			],
			rows: [
				[2, 8, 2, "ٱلنَّاسِ", 0, 0, "N", "N", "", ""],
				[38, 3, 7, "مَنَاصٍ", 1, 1, "N", "N", "", ""],
			],
		};
		for (const root of ["nws", "نوس"]) {
			const hits = searchExamples(index, { ...baseQuery, root });
			expect(
				hits.map((hit) => hit.root),
				root,
			).toEqual(["nws"]);
		}
		expect(countExamples(index, { ...baseQuery, root: "nwS" })).toBe(1);
		expect(countExamples(index, { ...baseQuery, lemma: "n~aAs" })).toBe(1);
	});

	it("filters examples by part of speech", () => {
		const nounHits = searchExamples(mockIndex, { ...baseQuery, pos: "N" });
		expect(nounHits).toHaveLength(1);
		expect(nounHits[0]?.arabic).toBe("بِسْمِ");

		const adjHits = searchExamples(mockIndex, { ...baseQuery, pos: "ADJ" });
		expect(adjHits).toHaveLength(2);
	});

	it("filters examples by syntactic relation", () => {
		const possHits = searchExamples(mockIndex, {
			...baseQuery,
			relation: "poss",
		});
		expect(possHits).toHaveLength(1);
		expect(possHits[0]?.arabic).toBe("ٱللَّهِ");
	});

	it("counts total matching examples accurately", () => {
		const count = countExamples(mockIndex, { ...baseQuery, root: "رحم" });
		expect(count).toBe(2);

		const zeroCount = countExamples(mockIndex, {
			...baseQuery,
			root: "غير_موجود",
		});
		expect(zeroCount).toBe(0);
	});

	it("computes lemma, form, POS, and non-particle relation facets", () => {
		const indexWithForm: WordIndex = {
			...mockIndex,
			rows: [
				...mockIndex.rows,
				[1, 2, 1, "عَلَّمَ", 0, 0, "V", "V", "form=II", "circ,neg"],
			],
		};
		const facets = exampleFacets(indexWithForm, { ...baseQuery, pos: "V" });
		expect(facets.lemmas.length).toBeGreaterThan(0);
		expect(facets.forms).toEqual([{ key: "II", label: "II", count: 1 }]);
		expect(facets.poses).toEqual([{ key: "V", label: "V", count: 1 }]);
		expect(facets.relations).toEqual([
			{ key: "circ", label: "circ", count: 1 },
		]);
	});

	it("summarizes morphological features", () => {
		expect(featureSummary("")).toBe("");
		const summary = featureSummary("form=II asp=PERF voice=ACT");
		expect(summary).toBe("ماض · فَعَّلَ · معلوم");
	});
});
