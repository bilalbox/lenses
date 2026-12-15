import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadVerseTranslation } from "../../src/lib/translation";

const store = new Map<string, string>();

describe("loadVerseTranslation", () => {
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

	afterEach(() => {
		store.clear();
		vi.unstubAllGlobals();
	});

	it("returns cached translation from localStorage if available", async () => {
		store.set("lenses-tr:english_saheeh:1:1", "In the name of Allah");
		const text = await loadVerseTranslation("english_saheeh", 1, 1);
		expect(text).toBe("In the name of Allah");
	});

	it("fetches and caches translation on network success", async () => {
		const mockFetch = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				result: { translation: "All praise is due to Allah" },
			}),
		});
		vi.stubGlobal("fetch", mockFetch);

		const text = await loadVerseTranslation("english_saheeh", 1, 2);
		expect(text).toBe("All praise is due to Allah");
		expect(store.get("lenses-tr:english_saheeh:1:2")).toBe(
			"All praise is due to Allah",
		);

		// Second call should return in-memory cached promise without re-fetching
		const cached = await loadVerseTranslation("english_saheeh", 1, 2);
		expect(cached).toBe("All praise is due to Allah");
		expect(mockFetch).toHaveBeenCalledTimes(1);
	});

	it("resolves to empty string on network failure", async () => {
		const mockFetch = vi.fn().mockRejectedValue(new Error("Network offline"));
		vi.stubGlobal("fetch", mockFetch);

		const text = await loadVerseTranslation("indonesian_sabiq", 99, 99);
		expect(text).toBe("");
	});
});

describe("recovering translations", () => {
	afterEach(() => vi.unstubAllGlobals());
	it.each([
		new Error("offline"),
		new Response("", { status: 503 }),
		new Response("{"),
		Response.json({ result: { translation: " " } }),
	])("retries empty responses %#", async (failure) => {
		vi.resetModules();
		const { loadVerseTranslation: load } = await import(
			"../../src/lib/translation"
		);
		const fetchMock = vi
			.fn()
			.mockResolvedValue(Response.json({ result: { translation: " text " } }));
		if (failure instanceof Error) fetchMock.mockRejectedValueOnce(failure);
		else fetchMock.mockResolvedValueOnce(failure);
		vi.stubGlobal("fetch", fetchMock);
		vi.stubGlobal("localStorage", {
			getItem: () => null,
			setItem: () => {
				throw Error("quota");
			},
		});
		const read = () => load("english_saheeh", 1, 3);
		expect(await Promise.all([read(), read()])).toEqual(["", ""]);
		expect(await read()).toBe("text");
		expect(await read()).toBe("text");
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
