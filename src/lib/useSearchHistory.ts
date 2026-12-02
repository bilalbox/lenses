import { useSyncExternalStore } from "react";
import {
	HISTORY_KEY,
	historyEnabled,
	OFF_KEY,
	onHistoryChange,
	type SearchEntry,
	savedSearches,
} from "./searchHistory";

function subscribe(listener: () => void) {
	const stop = onHistoryChange(listener);
	// Another tab's change arrives as a storage event.
	const onStorage = (event: StorageEvent) => {
		if (event.key === HISTORY_KEY || event.key === OFF_KEY) listener();
	};
	window.addEventListener("storage", onStorage);
	return () => {
		stop();
		window.removeEventListener("storage", onStorage);
	};
}

export function useSearchHistory(): SearchEntry[] {
	return useSyncExternalStore(subscribe, savedSearches, () => []);
}

export function useHistoryEnabled(): boolean {
	return useSyncExternalStore(subscribe, historyEnabled, () => true);
}
