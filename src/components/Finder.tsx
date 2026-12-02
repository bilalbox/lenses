import { type RefObject, useEffect, useState } from "react";
import { stripDiacritics } from "../lib/arabic";
import { useI18n } from "../lib/i18n/I18nContext";
import { loadLayer } from "../lib/layers";
import { clearResultsTrail } from "../lib/resultsMemory";
import { findPath } from "../lib/route";
import { searchVerses, type VerseMatch } from "../lib/search";
import {
	recordSearch,
	type SearchEntry,
	verseSearchEntry,
} from "../lib/searchHistory";
import type { VerseTranslationRow } from "../lib/types";
import { navigateHash } from "./AppPages";
import { highlight } from "./Highlight";
import { CloseIcon, SearchIcon } from "./Icons";
import { RecentSearches } from "./RecentSearches";

/** Hits the dropdown previews; the find page has the rest. */
const PREVIEW = 5;

interface Results {
	query: string;
	hits: VerseMatch[];
	total: number;
	/** The hits carry the Indonesian rather than the English. */
	translated?: boolean;
}

/** ID mode shows and searches the Indonesian; if it can't load, the English stands in. */
function loadTranslations(
	locale: string,
): Promise<VerseTranslationRow[] | undefined> {
	if (locale !== "id") return Promise.resolve(undefined);
	return loadLayer("versesId").catch(() => undefined);
}

interface Props {
	finderRef: RefObject<HTMLDivElement | null>;
	open: boolean;
	onOpen: () => void;
	onClose: (returnFocus: boolean) => void;
}

/**
 * What Enter does: open the verse a `2:58` query or a lone hit names, otherwise
 * list every hit on the find page. Results from an older query don't count.
 */
function enterTarget(results: Results, query: string): VerseMatch | "all" {
	if (results.query !== query) return "all";
	const [first] = results.hits;
	if (first?.jump) return first;
	if (first && results.total === 1) return first;
	return "all";
}

export function Finder({ finderRef, open, onOpen, onClose }: Props) {
	const { t, locale } = useI18n();
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<Results>({
		query: "",
		hits: [],
		total: 0,
	});
	const trimmed = query.trim();

	useEffect(() => {
		if (!trimmed) {
			setResults({ query: "", hits: [], total: 0 });
			return;
		}
		let cancel = false;
		Promise.all([loadLayer("verses"), loadTranslations(locale)])
			.then(([rows, translations]) => {
				if (cancel) return;
				const found = searchVerses(rows, trimmed, PREVIEW, translations);
				setResults({
					query: trimmed,
					...found,
					translated: Boolean(translations),
				});
			})
			.catch(() => {
				if (!cancel) setResults({ query: trimmed, hits: [], total: 0 });
			});
		return () => {
			cancel = true;
		};
	}, [trimmed, locale]);

	// Opening anything from here starts a new trail, so the reader's way back to
	// an earlier results page no longer applies.
	const leave = (path: string) => {
		onClose(false);
		setQuery("");
		clearResultsTrail();
		navigateHash(path);
	};
	const openHit = (hit: VerseMatch) => {
		recordSearch(verseSearchEntry(trimmed));
		leave(`/${hit.sura}/${hit.verse}`);
	};
	const seeAll = () => {
		recordSearch(verseSearchEntry(trimmed));
		leave(findPath({ q: trimmed }));
	};
	const reopen = (entry: SearchEntry) => {
		recordSearch(entry);
		leave(entry.path);
	};

	const current = results.query === trimmed;
	const target = trimmed ? enterTarget(results, trimmed) : null;
	const showList = open && trimmed && current;

	return (
		<div
			id="finder"
			ref={finderRef}
			className={`finder${open ? " is-open" : ""}`}
		>
			<SearchIcon className="finder-icon" aria-hidden="true" />
			<input
				type="search"
				enterKeyHint="search"
				aria-keyshortcuts="/ Control+K Meta+K"
				value={query}
				dir="auto"
				placeholder={t.common.searchPlaceholder}
				aria-label={t.common.searchAria}
				onChange={(event) => {
					setQuery(event.target.value);
					onOpen();
				}}
				onFocus={onOpen}
				onKeyDown={(event) => {
					if (event.key === "Enter" && target) {
						event.preventDefault();
						if (target === "all") seeAll();
						else openHit(target);
					}
					if (event.key === "Escape") {
						event.stopPropagation();
						event.currentTarget.blur();
						onClose(open);
					}
				}}
			/>
			<span className="finder-kbd" aria-hidden="true">
				/
			</span>
			<button
				type="button"
				className="icon-button finder-close"
				aria-label={t.common.closeSearchAria}
				onClick={() => onClose(true)}
			>
				<CloseIcon />
			</button>
			{open && !trimmed ? (
				<div className="finder-results finder-recent">
					<RecentSearches limit={8} onPick={reopen} />
				</div>
			) : null}
			{showList ? (
				<ul className="finder-results">
					{results.hits.length ? null : (
						<li className="finder-empty">{t.common.noVersesMatch}</li>
					)}
					{results.hits.map((hit) => (
						<li key={`${hit.sura}:${hit.verse}`}>
							<button type="button" onClick={() => openHit(hit)}>
								<b>
									{hit.sura}:{hit.verse}
									{target === hit ? <EnterKey /> : null}
								</b>
								<span className="hit-ar" lang="ar" dir="rtl">
									{highlight(hit.arabic, stripDiacritics(query))}
								</span>
								<span
									className="hit-en"
									lang={results.translated ? "id" : "en"}
								>
									{highlight(hit.translation, stripDiacritics(query))}
								</span>
							</button>
						</li>
					))}
					{results.total > 1 ? (
						<li className="finder-all">
							<button type="button" onClick={seeAll}>
								<span>
									{t.common.seeAll} · {t.common.versesCount(results.total)}
								</span>
								{target === "all" ? <EnterKey /> : null}
							</button>
						</li>
					) : null}
				</ul>
			) : null}
		</div>
	);
}

/** Marks the row Enter will open. */
function EnterKey() {
	return (
		<span className="finder-enter" aria-hidden="true">
			↵
		</span>
	);
}
