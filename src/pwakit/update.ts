// From pwakit: change it there, then run `pk upgrade`.

/**
 * A newer version of the app. The service worker downloads it and waits. It takes over only when
 * someone asks, because that reloads the page.
 *
 * Needs a service worker that waits: it must not call skipWaiting() on install, only when it
 * receives `{ type: "SKIP_WAITING" }`. Workbox does this with vite-plugin-pwa's `prompt` type.
 *
 * `subscribe` calls back at once and on every change, so an instance is a Svelte store, and also
 * works with React's useSyncExternalStore.
 */

export type UpdateStatus =
	/** There is no service worker here. */
	| "unavailable"
	| "idle"
	/** The three below only follow check(), never a look in the background. */
	| "checking"
	| "downloading"
	| "current"
	/** The check did not succeed, for example without a connection. */
	| "failed"
	/** apply() loads the newer version. */
	| "ready"
	| "applying";

/** A background look happens at most this often, in ms. */
const LOOK_EVERY = 60 * 60 * 1000;
/** How long a worker gets to take over before the update is offered again, in ms. */
const TAKEOVER_LIMIT = 10_000;

export interface UpdateEnvironment {
	container: EventTarget & { readonly controller: unknown };
	page: EventTarget & { readonly visibilityState: string };
	online: () => boolean;
	reload: () => void;
}

const browser = (): UpdateEnvironment => ({
	container: navigator.serviceWorker,
	page: document,
	online: () => navigator.onLine,
	reload: () => location.reload(),
});

/** Resolves once a worker is installed, or has failed to install. */
function installed(worker: ServiceWorker): Promise<void> {
	return new Promise((resolve) => {
		const see = () => {
			if (worker.state === "installing" || worker.state === "parsed") return;
			worker.removeEventListener("statechange", see);
			resolve();
		};
		worker.addEventListener("statechange", see);
		see();
	});
}

export class AppUpdates {
	#status: UpdateStatus = "unavailable";
	#listeners = new Set<(status: UpdateStatus) => void>();
	#registration: ServiceWorkerRegistration | null = null;
	#env: UpdateEnvironment | null = null;
	#looked = 0;
	#holds = 0;
	#takeover: ReturnType<typeof setTimeout> | undefined;
	#reloading = false;
	/** Another tab applied the update: this page is old, and no worker is waiting. */
	#outdated = false;

	get status(): UpdateStatus {
		return this.#status;
	}

	subscribe(listener: (status: UpdateStatus) => void): () => void {
		this.#listeners.add(listener);
		listener(this.#status);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	/** Call once, with the app's registration. */
	watch(
		registration: ServiceWorkerRegistration,
		env: UpdateEnvironment = browser(),
	): void {
		if (this.#registration) return;
		this.#registration = registration;
		this.#env = env;
		this.#looked = Date.now(); // The browser looks by itself when a page opens.
		this.#set("idle");

		const follow = (worker: ServiceWorker | null) => {
			if (!worker) return;
			const see = () => this.#settle(worker);
			worker.addEventListener("statechange", see);
			see();
		};
		follow(registration.waiting);
		follow(registration.installing);
		registration.addEventListener("updatefound", () =>
			follow(registration.installing),
		);

		// On a first visit the worker claims the page that installed it, which is no update.
		let controlled = Boolean(env.container.controller);
		env.container.addEventListener("controllerchange", () => {
			if (this.#status === "applying") this.#reload();
			else if (controlled) {
				this.#outdated = true;
				this.#set("ready");
			}
			controlled = true;
		});

		// An installed app can stay open for days.
		env.page.addEventListener("visibilitychange", () => {
			if (env.page.visibilityState === "visible") this.look();
		});
	}

	/** Looks in the background, at most hourly. Says nothing unless there is an update. */
	look(): void {
		if (!this.#registration || !this.#env?.online()) return;
		if (Date.now() - this.#looked < LOOK_EVERY) return;
		this.#looked = Date.now();
		this.#registration.update().catch(() => {});
	}

	/** Looks now, because someone asked, and downloads what it finds. */
	async check(): Promise<void> {
		const registration = this.#registration;
		if (!registration || this.#busy() || this.#status === "ready") return;
		if (!this.#env?.online()) return this.#set("failed");
		this.#looked = Date.now();
		this.#set("checking");
		try {
			// update() queues behind a version that is already on its way.
			if (!registration.installing) await registration.update();
			const worker = registration.installing;
			// Without an active worker, this is the first visit's own version arriving.
			if (worker && registration.active) {
				if (this.#checking()) this.#set("downloading");
				await installed(worker);
				if (worker.state === "redundant") throw new Error("install failed");
			}
			if (this.#checking()) this.#set("current");
		} catch {
			if (this.#checking()) this.#set("failed");
		}
	}

	/** Loads the newer version: now, or once nothing holds the page. */
	apply(): void {
		if (this.#status !== "ready") return;
		this.#set("applying");
		if (this.#holds === 0) this.#takeOver();
	}

	/**
	 * Keeps an update from reloading the page while something must not be cut off, such as a
	 * download. Call what it returns when that is over.
	 */
	hold(): () => void {
		this.#holds++;
		let held = true;
		return () => {
			if (!held) return;
			held = false;
			this.#holds--;
			if (this.#holds === 0 && this.#status === "applying") this.#takeOver();
		};
	}

	#takeOver() {
		const waiting = this.#registration?.waiting;
		if (!waiting) return this.#reload();
		waiting.postMessage({ type: "SKIP_WAITING" });
		clearTimeout(this.#takeover);
		this.#takeover = setTimeout(() => {
			if (this.#status === "applying" && !this.#reloading) this.#set("ready");
		}, TAKEOVER_LIMIT);
	}

	/** A worker that was found has changed state. */
	#settle(worker: ServiceWorker) {
		const registration = this.#registration;
		if (worker.state === "installed") {
			// With no active worker it is the first version, which activates by itself.
			if (registration?.active && this.#status !== "applying") {
				this.#set("ready");
			}
		} else if (worker.state === "activated") {
			// A page loaded past the worker (Shift+Reload) may get no controllerchange.
			if (this.#status === "applying") this.#reload();
		} else if (worker.state === "redundant") {
			const gone = !registration?.waiting && !this.#outdated;
			if (this.#status === "ready" && gone) this.#set("idle");
		}
	}

	#reload() {
		// Held: the page stays until release, which comes back here.
		if (this.#reloading || this.#holds > 0) return;
		this.#reloading = true;
		clearTimeout(this.#takeover);
		this.#env?.reload();
	}

	#checking() {
		return this.#status === "checking" || this.#status === "downloading";
	}

	#busy() {
		return this.#checking() || this.#status === "applying";
	}

	#set(status: UpdateStatus) {
		if (status === this.#status) return;
		this.#status = status;
		for (const listener of this.#listeners) listener(status);
	}
}
