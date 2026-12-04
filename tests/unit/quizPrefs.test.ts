import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	isQuizLens,
	loadBalaghaQuizEnabled,
	loadQuizProgress,
	loadUsulQuizEnabled,
	saveBalaghaQuizEnabled,
	saveQuizProgress,
	saveUsulQuizEnabled,
} from "../../src/lib/quizPrefs";

const store = new Map<string, string>();

describe("quizPrefs", () => {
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
	});

	it("validates quiz lens identifiers", () => {
		expect(isQuizLens("irab")).toBe(true);
		expect(isQuizLens("sarf")).toBe(true);
		expect(isQuizLens("mutashabih")).toBe(true);
		expect(isQuizLens("usul")).toBe(true);
		expect(isQuizLens("other")).toBe(false);
		expect(isQuizLens(null)).toBe(false);
		expect(isQuizLens(undefined)).toBe(false);
	});

	it("returns defaults when empty or corrupt", () => {
		expect(loadQuizProgress()).toEqual({
			lens: "irab",
			streak: 0,
			score: { solved: 0, attempts: 0 },
		});

		store.set("lenses-quiz-progress", "{bad-json");
		expect(loadQuizProgress()).toEqual({
			lens: "irab",
			streak: 0,
			score: { solved: 0, attempts: 0 },
		});
	});

	it("saves and restores valid progress and clamps solved <= attempts", () => {
		saveQuizProgress({
			lens: "mutashabih",
			streak: 4,
			score: { solved: 7, attempts: 10 },
		});
		expect(loadQuizProgress()).toEqual({
			lens: "mutashabih",
			streak: 4,
			score: { solved: 7, attempts: 10 },
		});

		store.set(
			"lenses-quiz-progress",
			JSON.stringify({
				lens: "unknown",
				streak: -2,
				score: { solved: 12, attempts: 5 },
			}),
		);
		expect(loadQuizProgress()).toEqual({
			lens: "irab",
			streak: 0,
			score: { solved: 5, attempts: 5 },
		});
	});

	it("handles localStorage errors gracefully", () => {
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: () => {
					throw new Error("storage error");
				},
				setItem: () => {
					throw new Error("storage error");
				},
			},
		});

		expect(() =>
			saveQuizProgress({
				lens: "sarf",
				streak: 1,
				score: { solved: 1, attempts: 1 },
			}),
		).not.toThrow();
		expect(loadQuizProgress()).toEqual({
			lens: "irab",
			streak: 0,
			score: { solved: 0, attempts: 0 },
		});
	});

	it("defaults usul quiz toggle to false and persists changes", () => {
		expect(loadUsulQuizEnabled()).toBe(false);

		saveUsulQuizEnabled(true);
		expect(loadUsulQuizEnabled()).toBe(true);

		saveUsulQuizEnabled(false);
		expect(loadUsulQuizEnabled()).toBe(false);
	});

	it("defaults balagha quiz toggle to false and persists changes", () => {
		expect(loadBalaghaQuizEnabled()).toBe(false);

		saveBalaghaQuizEnabled(true);
		expect(loadBalaghaQuizEnabled()).toBe(true);

		saveBalaghaQuizEnabled(false);
		expect(loadBalaghaQuizEnabled()).toBe(false);
	});
});
