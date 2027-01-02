import { useCallback, useSyncExternalStore } from "react";
import { AppUpdates, type UpdateStatus } from "../pwakit/update";

/** The newer version of Lenses, if there is one. main.tsx hands it the service worker. */
export const appUpdates = new AppUpdates();

export function useUpdateStatus(): UpdateStatus {
	return useSyncExternalStore(
		useCallback((changed) => appUpdates.subscribe(changed), []),
		() => appUpdates.status,
	);
}
