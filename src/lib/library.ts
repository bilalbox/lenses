import { homeVerse } from "./home";
import { layerUrl } from "./layers";
import type { Manifest } from "./types";

export interface LibraryProgress {
	done: number;
	total: number;
	status: "saving" | "ready" | "incomplete";
}

const listeners = new Set<(progress: LibraryProgress) => void>();
let latest: LibraryProgress | null = null;
let started = false;

function publish(progress: LibraryProgress) {
	latest = progress;
	for (const listener of listeners) listener(progress);
}

export function watchLibrary(listener: (progress: LibraryProgress) => void) {
	listeners.add(listener);
	if (latest) listener(latest);
	return () => {
		listeners.delete(listener);
	};
}

/** Download the corpus into the service worker cache without blocking the open verse. */
export function startLibrary(manifest: Manifest) {
	if (started) return;
	started = true;
	// Data Saver on: skip the ~90 MB bulk download; surahs still cache as opened.
	if (
		(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
	) {
		return;
	}
	void fill(manifest);
}

async function fill(manifest: Manifest) {
	const surahs = manifest.units.map((unit) => unit.n);
	surahs.sort((a, b) => {
		if (a === homeVerse.sura) return -1;
		if (b === homeVerse.sura) return 1;
		return a - b;
	});
	const urls = [
		layerUrl("manifest"),
		...surahs.map((sura) => layerUrl("surah", sura)),
		layerUrl("verses"),
		layerUrl("versesId"),
		layerUrl("words"),
		layerUrl("wordStats"),
	];

	await download(urls);
}

const wait = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));
let retry: (() => Promise<void>) | undefined;
export function retryLibrary() {
	return retry?.();
}

async function missing(urls: string[]) {
	const keys = await caches.keys();
	if (!keys.includes("lenses-quran")) return urls;
	const cache = await caches.open("lenses-quran");
	const entries = new Set((await cache.keys()).map((request) => request.url));
	return urls.filter((url) => !entries.has(new URL(url, location.href).href));
}

async function download(urls: string[], pending = urls) {
	retry = undefined;
	const total = urls.length;
	let done = total - pending.length;
	publish({ done, total, status: "saving" });
	let remaining = pending;
	try {
		if (navigator.serviceWorker && !navigator.serviceWorker.controller) {
			// Activation can precede clients.claim() on the first visit.
			const worker = navigator.serviceWorker;
			await new Promise<void>((resolve) => {
				const finish = () => {
					clearTimeout(timeout);
					worker.removeEventListener("controllerchange", finish);
					resolve();
				};
				const timeout = setTimeout(finish, 4000);
				worker.addEventListener("controllerchange", finish);
			});
		}
		if (!navigator.serviceWorker?.controller || !globalThis.caches) return;
		void navigator.storage?.persist?.().catch(() => false);
		await fetchQueue(pending, () => {
			done++;
			publish({ done, total, status: "saving" });
		});
		// Workbox writes can finish after the response body is consumed.
		for (const delay of [0, 100, 400, 1000]) {
			if (delay) await wait(delay);
			remaining = await missing(urls);
			if (!remaining.length) break;
		}
	} catch {
		// Private browsing or a storage error can prevent verification.
		remaining = urls;
	} finally {
		if (remaining.length) retry = () => download(urls, remaining);
		publish({
			done: total - remaining.length,
			total,
			status: remaining.length ? "incomplete" : "ready",
		});
	}
}

async function fetchQueue(urls: string[], processed: () => void) {
	let cursor = 0;
	async function worker() {
		for (;;) {
			const index = cursor;
			cursor += 1;
			if (index >= urls.length) return;
			const url = urls[index];
			if (!url) return;
			try {
				const response = await fetch(url);
				if (!response.ok) throw new Error(String(response.status));
				await response.arrayBuffer();
			} catch {
				// Cache verification determines what to retry. The open verse does not depend on this queue.
			}
			processed();
		}
	}

	await Promise.all([worker(), worker(), worker()]);
}
