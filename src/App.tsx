import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AppPages, navigateHash } from "./components/AppPages";
import { BackToResults } from "./components/BackToResults";
import { Finder } from "./components/Finder";
import {
	ChevronLeftIcon,
	ChevronRightIcon,
	GearIcon,
	SearchIcon,
} from "./components/Icons";
import { SettingsModal } from "./components/SettingsModal";
import { UpdateNotice } from "./components/Updates";
import {
	homeVerse,
	openingPath,
	rememberPath,
	rememberVerse,
	resumePath,
} from "./lib/home";
import { useI18n } from "./lib/i18n/I18nContext";
import { useLayer } from "./lib/layers";
import {
	type LibraryProgress,
	startLibrary,
	watchLibrary,
} from "./lib/library";
import { adjacentVerse } from "./lib/manifest";
import {
	isQuizLens,
	loadBalaghaQuizEnabled,
	loadUsulQuizEnabled,
	saveBalaghaQuizEnabled,
	saveUsulQuizEnabled,
} from "./lib/quizPrefs";
import {
	loadReaderPrefs,
	type ReaderLayerKey,
	type ReaderPrefs,
	saveReaderPrefs,
} from "./lib/readerPrefs";
import { clearResultsTrail } from "./lib/resultsMemory";
import {
	examplesPath,
	parseRoute,
	readJump,
	retiredPageRedirect,
	validVerse,
} from "./lib/route";
import type { ExampleQuery, Manifest, Route } from "./lib/types";

/** Pages a verse opened from results can go between without losing the way back. */
const TRAIL_PAGES = new Set<Route["page"]>(["verse", "find", "search"]);

function stepAdjacentVerse(
	manifest: Manifest,
	sura: number,
	verse: number,
	delta: number,
) {
	const next = adjacentVerse(manifest, sura, verse, delta);
	if (next) navigateHash(`/${next.sura}/${next.verse}`);
}

/** Publishes an element's live height as a root CSS variable, so fixed layers
 * (word sheet, dock, topbar) can stack against each other without guessing.
 * Returns a callback ref; it re-attaches whenever the element mounts. */
function useHeightVar(name: string) {
	return useCallback(
		(el: HTMLElement | null) => {
			if (!el) return;
			const root = document.documentElement.style;
			const sync = () => root.setProperty(name, `${el.offsetHeight}px`);
			sync();
			const observer = new ResizeObserver(sync);
			observer.observe(el);
			return () => {
				observer.disconnect();
				root.removeProperty(name);
			};
		},
		[name],
	);
}

function isTypingTarget(target: EventTarget | null) {
	const el = target as HTMLElement | null;
	return Boolean(
		el &&
			(["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) ||
				el.isContentEditable),
	);
}

function rememberRoute(route: Route) {
	if (route.page === "verse") {
		rememberVerse(route.sura, route.verse);
		rememberPath(`/${route.sura}/${route.verse}`);
	} else if (route.page === "quiz") {
		rememberPath(isQuizLens(route.tab) ? `/quiz?lens=${route.tab}` : "/quiz");
	} else if (route.page === "surahs") {
		rememberPath("/surahs");
	} else if (route.page === "search") {
		rememberPath(examplesPath(route.example));
	}
}

export function App() {
	const { t, dir, formatNumber } = useI18n();
	const [route, setRoute] = useState(() =>
		parseRoute(location.hash || `#${resumePath()}`),
	);
	const { data: manifest, error } = useLayer("manifest");
	const [theme, setTheme] = useState(
		() => document.documentElement.dataset.theme || "light",
	);
	const [readerPrefs, setReaderPrefs] = useState<ReaderPrefs>(() =>
		loadReaderPrefs(),
	);
	const [usulQuizEnabled, setUsulQuizEnabled] = useState<boolean>(() =>
		loadUsulQuizEnabled(),
	);
	const [balaghaQuizEnabled, setBalaghaQuizEnabled] = useState<boolean>(() =>
		loadBalaghaQuizEnabled(),
	);
	const [searchOpen, setSearchOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [install, setInstall] = useState<BeforeInstallPromptEvent | null>(null);
	const [library, setLibrary] = useState<LibraryProgress | null>(null);
	// Verse stepping only means something in the reader.
	const showDock = route.page === "verse";
	const finderRef = useRef<HTMLDivElement | null>(null);
	const searchToggleRef = useRef<HTMLButtonElement | null>(null);
	const topbarRef = useHeightVar("--topbar-h");
	const dockRef = useHeightVar("--dock-h");

	const focusSearch = useCallback(() => {
		setSearchOpen(true);
		requestAnimationFrame(() => {
			const input = finderRef.current?.querySelector("input");
			input?.focus();
			input?.select();
		});
	}, []);

	const closeSearch = useCallback((returnFocus = false) => {
		setSearchOpen(false);
		if (returnFocus) searchToggleRef.current?.focus();
	}, []);

	// One search, reachable from every screen: "/" or Ctrl/⌘+K focuses it.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const combo =
				(event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
			if (combo || (event.key === "/" && !isTypingTarget(event.target))) {
				event.preventDefault();
				focusSearch();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [focusSearch]);

	// A tap anywhere outside the finder puts it away.
	useEffect(() => {
		if (!searchOpen) return;
		const onPointer = (event: PointerEvent) => {
			const target = event.target as Node;
			if (finderRef.current?.contains(target)) return;
			if (searchToggleRef.current?.contains(target)) return;
			setSearchOpen(false);
		};
		document.addEventListener("pointerdown", onPointer);
		return () => document.removeEventListener("pointerdown", onPointer);
	}, [searchOpen]);

	useEffect(() => {
		if (!location.hash) location.replace(`#${resumePath()}`);
		const onHash = () => {
			const redirect = retiredPageRedirect(location.hash);
			if (redirect) location.replace(`#${redirect}`);
			setRoute(parseRoute(location.hash));
		};
		onHash();
		window.addEventListener("hashchange", onHash);
		return () => window.removeEventListener("hashchange", onHash);
	}, []);

	useEffect(() => {
		if (route.page === "verse") {
			if (!manifest) return;
			if (!validVerse(manifest, route)) {
				location.replace(`#/${homeVerse.sura}/${homeVerse.verse}`);
				return;
			}
		}
		rememberRoute(route);
	}, [route, manifest]);

	// The reader's way back to results lasts while the reader moves between
	// verses and results; going anywhere else ends it.
	useEffect(() => {
		if (!TRAIL_PAGES.has(route.page)) clearResultsTrail();
	}, [route.page]);

	useEffect(() => {
		return watchLibrary(setLibrary);
	}, []);

	useEffect(() => {
		if (manifest) startLibrary(manifest);
	}, [manifest]);

	useEffect(() => {
		if (route) setSearchOpen(false);
	}, [route]);

	useEffect(() => {
		const onPrompt = (event: Event) => {
			event.preventDefault();
			setInstall(event as BeforeInstallPromptEvent);
		};
		window.addEventListener("beforeinstallprompt", onPrompt);
		return () => window.removeEventListener("beforeinstallprompt", onPrompt);
	}, []);

	const selectTheme = (next: "light" | "dark") => {
		document.documentElement.dataset.theme = next;
		localStorage.setItem("lenses-theme", next);
		setTheme(next);
		const themeColorMeta = document.querySelector('meta[name="theme-color"]');
		if (themeColorMeta) {
			themeColorMeta.setAttribute(
				"content",
				next === "dark" ? "#101311" : "#f3efe6",
			);
		}
	};

	const toggleReaderPref = (key: ReaderLayerKey, next: boolean) => {
		setReaderPrefs((prev) => {
			const updated = { ...prev, [key]: next };
			saveReaderPrefs(updated);
			return updated;
		});
	};

	const toggleUsulQuiz = (next: boolean) => {
		saveUsulQuizEnabled(next);
		setUsulQuizEnabled(next);
	};

	const toggleBalaghaQuiz = (next: boolean) => {
		saveBalaghaQuizEnabled(next);
		setBalaghaQuizEnabled(next);
	};

	const openSearch = (next: Partial<ExampleQuery> = {}) => {
		setSearchOpen(false);
		navigateHash(examplesPath(next));
	};

	// Editing a search in place: the URL follows without a new history entry,
	// and the route updates now rather than on a later hashchange, so a
	// controlled input never sees a stale value.
	const replacePath = useCallback((path: string) => {
		history.replaceState(history.state, "", `#${path}`);
		setRoute(parseRoute(location.hash));
	}, []);

	return (
		<div className={`app page-${route.page}`}>
			<header className="topbar" ref={topbarRef}>
				<a
					className="mark"
					href={`#${route.page === "verse" ? `/${route.sura}/${route.verse}` : openingPath()}`}
				>
					{t.common.appName}
				</a>
				<Finder
					finderRef={finderRef}
					open={searchOpen}
					onOpen={() => setSearchOpen(true)}
					onClose={closeSearch}
				/>
				<nav>
					<a
						href="#/surahs"
						aria-current={route.page === "surahs" ? "page" : undefined}
					>
						{t.common.surahsNav}
					</a>
					<a
						href="#/search"
						aria-current={route.page === "search" ? "page" : undefined}
					>
						{t.common.examplesNav}
					</a>
					<a
						href="#/quiz"
						aria-current={route.page === "quiz" ? "page" : undefined}
					>
						{t.common.quizNav}
					</a>
					<button
						ref={searchToggleRef}
						type="button"
						className={`icon-button search-toggle-button${searchOpen ? " is-on" : ""}`}
						aria-label={t.common.searchAria}
						aria-expanded={searchOpen}
						aria-controls="finder"
						onClick={() => (searchOpen ? closeSearch() : focusSearch())}
					>
						<SearchIcon />
					</button>
					<button
						type="button"
						className="icon-button settings-toggle-button"
						onClick={() => setSettingsOpen(true)}
						aria-label={t.settings.buttonAria}
					>
						<GearIcon />
					</button>
				</nav>
			</header>
			<main>
				{error ? <p className="banner error">{error}</p> : null}
				{!manifest && !error ? (
					<div className="skeleton page-skeleton" aria-hidden="true">
						<span />
						<span />
						<span />
					</div>
				) : null}
				{route.page === "verse" ? <BackToResults /> : null}
				<Suspense
					fallback={
						<div className="skeleton page-skeleton" aria-hidden="true">
							<span />
							<span />
							<span />
						</div>
					}
				>
					{manifest &&
					(route.page !== "verse" || validVerse(manifest, route)) ? (
						<AppPages
							manifest={manifest}
							route={route}
							readerPrefs={readerPrefs}
							usulQuizEnabled={usulQuizEnabled}
							balaghaQuizEnabled={balaghaQuizEnabled}
							openSearch={openSearch}
							replacePath={replacePath}
							onOpenSettings={() => setSettingsOpen(true)}
						/>
					) : null}
				</Suspense>
			</main>
			{showDock ? (
				<nav className="dock" ref={dockRef} aria-label={t.common.verse}>
					<button
						type="button"
						onClick={() =>
							manifest &&
							stepAdjacentVerse(manifest, route.sura, route.verse, -1)
						}
					>
						{dir === "rtl" ? <ChevronRightIcon /> : <ChevronLeftIcon />}
						<span>{t.common.previous}</span>
					</button>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							if (!manifest) return;
							const ref = readJump(
								event.currentTarget,
								manifest,
								t.common.invalidVerse,
							);
							if (ref) navigateHash(`/${ref.sura}/${ref.verse}`);
						}}
					>
						<input
							name="jump"
							onInput={(event) => event.currentTarget.setCustomValidity("")}
							aria-label={t.common.chapterAndVerse}
							defaultValue={`${formatNumber(route.sura)}:${formatNumber(route.verse)}`}
							key={`${route.sura}:${route.verse}`}
						/>
					</form>
					<button
						type="button"
						onClick={() =>
							manifest &&
							stepAdjacentVerse(manifest, route.sura, route.verse, 1)
						}
					>
						<span>{t.common.next}</span>
						{dir === "rtl" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
					</button>
				</nav>
			) : null}
			<UpdateNotice quiet={settingsOpen || route.page === "quiz"} />
			<SettingsModal
				isOpen={settingsOpen}
				onClose={() => setSettingsOpen(false)}
				theme={theme}
				onSelectTheme={selectTheme}
				readerPrefs={readerPrefs}
				onToggleReaderPref={toggleReaderPref}
				usulQuizEnabled={usulQuizEnabled}
				onToggleUsulQuiz={toggleUsulQuiz}
				balaghaQuizEnabled={balaghaQuizEnabled}
				onToggleBalaghaQuiz={toggleBalaghaQuiz}
				library={library}
				canInstall={Boolean(install)}
				onInstall={() => {
					if (install) {
						void install.prompt();
						setInstall(null);
					}
				}}
			/>
		</div>
	);
}

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
}
