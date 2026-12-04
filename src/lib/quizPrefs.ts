import type { QuizLens } from "./quizCatalog";

const STORAGE_KEY = "lenses-quiz-progress";
const USUL_ENABLED_KEY = "lenses-quiz-usul-enabled";
const BALAGHA_ENABLED_KEY = "lenses-quiz-balagha-enabled";

export interface QuizProgress {
	lens: QuizLens;
	streak: number;
	score: { solved: number; attempts: number };
}

const DEFAULT_PROGRESS: QuizProgress = {
	lens: "irab",
	streak: 0,
	score: { solved: 0, attempts: 0 },
};

export function isQuizLens(
	value: string | null | undefined,
): value is QuizLens {
	return (
		value === "irab" ||
		value === "sarf" ||
		value === "mutashabih" ||
		value === "usul" ||
		value === "balagha"
	);
}

function nonNegInt(value: unknown): number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0
		? value
		: 0;
}

export function loadQuizProgress(): QuizProgress {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw)
			return { ...DEFAULT_PROGRESS, score: { ...DEFAULT_PROGRESS.score } };
		const parsed = JSON.parse(raw) as Partial<QuizProgress>;
		const lens = isQuizLens(parsed.lens) ? parsed.lens : DEFAULT_PROGRESS.lens;
		const streak = nonNegInt(parsed.streak);
		const attempts = nonNegInt(parsed.score?.attempts);
		const solved = Math.min(nonNegInt(parsed.score?.solved), attempts);
		return { lens, streak, score: { solved, attempts } };
	} catch {
		return { ...DEFAULT_PROGRESS, score: { ...DEFAULT_PROGRESS.score } };
	}
}

export function saveQuizProgress(progress: QuizProgress): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
	} catch {
		// private browsing / quota
	}
}

function loadQuizFlag(key: string): boolean {
	try {
		return localStorage.getItem(key) === "1";
	} catch {
		return false;
	}
}

function saveQuizFlag(key: string, enabled: boolean): void {
	try {
		if (enabled) localStorage.setItem(key, "1");
		else localStorage.removeItem(key);
	} catch {
		// private browsing / quota
	}
}

export function loadUsulQuizEnabled(): boolean {
	return loadQuizFlag(USUL_ENABLED_KEY);
}

export function saveUsulQuizEnabled(enabled: boolean): void {
	saveQuizFlag(USUL_ENABLED_KEY, enabled);
}

export function loadBalaghaQuizEnabled(): boolean {
	return loadQuizFlag(BALAGHA_ENABLED_KEY);
}

export function saveBalaghaQuizEnabled(enabled: boolean): void {
	saveQuizFlag(BALAGHA_ENABLED_KEY, enabled);
}
