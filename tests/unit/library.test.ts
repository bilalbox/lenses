import { afterEach, expect, it, vi } from "vitest";
import type { Manifest } from "../../src/lib/types";

const manifest = { units: [{ n: 1 }] } as Manifest;
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
async function setup() {
	vi.resetModules();
	vi.useFakeTimers();
	const library = await import("../../src/lib/library");
	const entries = new Set<string>();
	const href = "https://reader.test/";
	vi.stubGlobal("location", { href });
	vi.stubGlobal("navigator", { serviceWorker: { controller: {} } });
	vi.stubGlobal("caches", {
		keys: async () => ["lenses-quran"],
		open: async () => ({
			keys: async () => [...entries].map((url) => ({ url })),
		}),
	});
	const fetchMock = vi.fn(async (url: string) => {
		setTimeout(() => entries.add(new URL(url, href).href), 50);
		return new Response("{}");
	});
	vi.stubGlobal("fetch", fetchMock);
	const watch = vi.fn();
	library.watchLibrary(watch);
	return { library, fetchMock, watch };
}
it("verifies delayed cache writes and retries only missing responses", async () => {
	const { library, fetchMock, watch } = await setup();
	fetchMock
		.mockRejectedValueOnce(Error("offline"))
		.mockResolvedValueOnce(new Response("", { status: 503 }))
		.mockResolvedValueOnce(new Response("{}"));
	library.startLibrary(manifest);
	await vi.runAllTimersAsync();
	expect(watch).toHaveBeenLastCalledWith({
		status: "incomplete",
		done: 3,
		total: 6,
	});
	const retry = library.retryLibrary();
	expect(library.retryLibrary()).toBeUndefined();
	await vi.runAllTimersAsync();
	await retry;
	expect(fetchMock).toHaveBeenCalledTimes(9);
	const late = vi.fn();
	library.watchLibrary(late);
	expect(late).toHaveBeenCalledWith({ status: "ready", done: 6, total: 6 });
});
it("does not download without service worker control", async () => {
	const { library, fetchMock, watch } = await setup();
	vi.stubGlobal("navigator", {});
	library.startLibrary(manifest);
	expect(fetchMock).not.toHaveBeenCalled();
	expect(watch).toHaveBeenLastCalledWith({
		status: "incomplete",
		done: 0,
		total: 6,
	});
});
it("respects Data Saver", async () => {
	const { library, fetchMock, watch } = await setup();
	vi.stubGlobal("navigator", { connection: { saveData: true } });
	library.startLibrary(manifest);
	expect(fetchMock).not.toHaveBeenCalled();
	expect(watch).not.toHaveBeenCalled();
});

it("waits for first visit control and handles denied cache access", async () => {
	const { library, fetchMock, watch } = await setup();
	const worker = Object.assign(new EventTarget(), { controller: false });
	vi.stubGlobal("navigator", { serviceWorker: worker });
	vi.stubGlobal("caches", {
		keys: async () => {
			throw Error("denied");
		},
	});
	library.startLibrary(manifest);
	expect(fetchMock).not.toHaveBeenCalled();
	worker.controller = true;
	worker.dispatchEvent(new Event("controllerchange"));
	await vi.runAllTimersAsync();
	expect(fetchMock).toHaveBeenCalledTimes(6);
	expect(watch).toHaveBeenLastCalledWith({
		status: "incomplete",
		done: 0,
		total: 6,
	});
});
