import {
	useCallback,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";

const PREFIX = "lenses-results:";

interface Memory {
	limit: number;
	y: number;
}

function read(key: string): Memory | null {
	try {
		const raw = sessionStorage.getItem(PREFIX + key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<Memory>;
		if (typeof parsed.limit !== "number" || typeof parsed.y !== "number")
			return null;
		return { limit: parsed.limit, y: parsed.y };
	} catch {
		return null;
	}
}

/**
 * How many results a page shows, and where it was scrolled, remembered per URL
 * for the tab's session. Results render only after their data loads, which is
 * too late for the browser's own scroll restoration, so a page calls
 * `remember()` as it opens a hit and gets both back when Back returns to it.
 */
export function useResultsMemory(pageSize: number, ready: boolean) {
	const [saved] = useState(() => read(location.hash));
	const [limit, setLimit] = useState(saved?.limit ?? pageSize);
	const restored = useRef(false);

	useEffect(() => {
		if (!ready || !saved || restored.current) return;
		restored.current = true;
		try {
			sessionStorage.removeItem(PREFIX + location.hash);
		} catch {
			// sessionStorage may be unavailable; nothing to clean up then.
		}
		requestAnimationFrame(() => window.scrollTo(0, saved.y));
	}, [ready, saved]);

	const remember = useCallback(() => {
		try {
			const memory: Memory = { limit, y: window.scrollY };
			sessionStorage.setItem(PREFIX + location.hash, JSON.stringify(memory));
		} catch {
			// Without sessionStorage, Back simply starts at the top.
		}
	}, [limit]);

	return { limit, setLimit, remember };
}

/** The results page a verse was opened from, so the reader can offer a way back. */
export interface ResultsTrail {
	/** Hash path of the results page, filters included. */
	path: string;
	label: string;
}

const TRAIL_KEY = "lenses-results-trail";
const trailListeners = new Set<() => void>();
let trailRaw: string | null | undefined;
let trail: ResultsTrail | null = null;

function readTrail(): ResultsTrail | null {
	let raw: string | null = null;
	try {
		raw = sessionStorage.getItem(TRAIL_KEY);
	} catch {
		raw = null;
	}
	if (raw === trailRaw) return trail;
	trailRaw = raw;
	try {
		const parsed = raw ? (JSON.parse(raw) as Partial<ResultsTrail>) : null;
		trail =
			typeof parsed?.path === "string" && typeof parsed.label === "string"
				? { path: parsed.path, label: parsed.label }
				: null;
	} catch {
		trail = null;
	}
	return trail;
}

function writeTrail(next: ResultsTrail | null) {
	try {
		if (next) sessionStorage.setItem(TRAIL_KEY, JSON.stringify(next));
		else sessionStorage.removeItem(TRAIL_KEY);
	} catch {
		// Without sessionStorage the reader just has no way-back chip.
	}
	for (const listener of trailListeners) listener();
}

function subscribeTrail(listener: () => void) {
	trailListeners.add(listener);
	return () => {
		trailListeners.delete(listener);
	};
}

/**
 * Opens a verse from a results page: remembers the page as the way back, and
 * tags the verse's history entry so the way back can be a real Back (which
 * keeps the browser's history tidy) when it is the very next entry back.
 */
export function openFromResults(label: string, open: () => void) {
	const path = location.hash.slice(1);
	writeTrail({ path, label });
	open();
	history.replaceState({ ...history.state, fromResults: path }, "");
}

export function returnToResults(path: string) {
	const state = history.state as { fromResults?: string } | null;
	if (state?.fromResults === path) history.back();
	else location.hash = path;
}

export function clearResultsTrail() {
	if (readTrail()) writeTrail(null);
}

export function useResultsTrail(): ResultsTrail | null {
	return useSyncExternalStore(subscribeTrail, readTrail, () => null);
}
