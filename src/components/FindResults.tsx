import { type ReactNode, useMemo } from "react";
import { stripDiacritics } from "../lib/arabic";
import { useI18n } from "../lib/i18n/I18nContext";
import { useLayer } from "../lib/layers";
import { openFromResults, useResultsMemory } from "../lib/resultsMemory";
import { findVerses, type VerseMatch } from "../lib/search";
import { recordSearch, verseSearchEntry } from "../lib/searchHistory";
import type { FindQuery, Manifest } from "../lib/types";
import { highlight } from "./Highlight";
import { RecentSearches } from "./RecentSearches";

const PAGE = 40;
/** Surahs listed as filters before the rest are left to "Show more". */
const SURAH_FACETS = 8;

interface Props {
	manifest: Manifest;
	find: FindQuery;
	/** Puts the edited search in the URL, replacing the current history entry. */
	onFind: (next: FindQuery) => void;
	onOpen: (sura: number, verse: number) => void;
	/** Goes to another page with a new history entry (a recent search). */
	onNavigate: (path: string) => void;
}

interface SurahCount {
	sura: number;
	count: number;
}

/** Surahs with the most hits first; the selected one stays listed even when small. */
function surahCounts(matches: VerseMatch[], selected?: number): SurahCount[] {
	const counts = new Map<number, number>();
	for (const hit of matches)
		counts.set(hit.sura, (counts.get(hit.sura) ?? 0) + 1);
	const ranked = [...counts]
		.map(([sura, count]) => ({ sura, count }))
		.sort((a, b) => b.count - a.count || a.sura - b.sura);
	const top = ranked.slice(0, SURAH_FACETS);
	const chosen = ranked.find((entry) => entry.sura === selected);
	if (chosen && !top.includes(chosen)) top.push(chosen);
	return top;
}

export function FindResults({
	manifest,
	find,
	onFind,
	onOpen,
	onNavigate,
}: Props) {
	const { t, locale, formatNumber } = useI18n();
	const { data: verses, error } = useLayer("verses");
	// ID mode shows and searches the Indonesian; if it can't load, the English stands in.
	const indonesian = useLayer("versesId", { enabled: locale === "id" });
	const translations = indonesian.data;
	const rows = locale === "id" && indonesian.loading ? undefined : verses;
	const { q, surah } = find;

	const matches = useMemo(
		() => (rows ? findVerses(rows, q, translations) : []),
		[rows, q, translations],
	);
	const shown = useMemo(
		() => (surah ? matches.filter((hit) => hit.sura === surah) : matches),
		[matches, surah],
	);
	const surahs = useMemo(() => surahCounts(matches, surah), [matches, surah]);

	const { limit, setLimit, remember } = useResultsMemory(
		PAGE,
		Boolean(rows && q.trim()),
	);
	const update = (patch: Partial<FindQuery>) => {
		setLimit(PAGE);
		onFind({ ...find, ...patch });
	};
	const needle = stripDiacritics(q.trim());
	const unitName = (sura: number) =>
		manifest.units.find((unit) => unit.n === sura)?.name ?? "";

	return (
		<div className="search-page find-page anim-soft-enter">
			<header className="page-intro">
				<h1>{t.find.pageTitle}</h1>
			</header>
			<form
				className="filters"
				role="search"
				onSubmit={(event) => {
					event.preventDefault();
					recordSearch(verseSearchEntry(q));
				}}
			>
				<label className="filter-text">
					<span className="visually-hidden">{t.common.searchAria}</span>
					<input
						type="search"
						enterKeyHint="search"
						dir="auto"
						value={q}
						placeholder={t.common.searchPlaceholder}
						onChange={(event) =>
							// A new query has new surahs; keep only the text filter.
							update({ q: event.target.value, surah: undefined })
						}
					/>
				</label>
			</form>
			{error ? <p className="banner error">{error}</p> : null}
			{!rows && !error ? (
				<div className="skeleton" aria-hidden="true">
					<span />
					<span />
				</div>
			) : null}
			{rows && !q.trim() ? (
				<>
					<p className="hint">{t.find.emptyHint}</p>
					<RecentSearches
						className="recent-page"
						onPick={(entry) => {
							recordSearch(entry);
							onNavigate(entry.path);
						}}
					/>
				</>
			) : null}
			{rows && q.trim() ? (
				<>
					<p className="result-count">
						<strong>{formatNumber(shown.length)}</strong>
						<span>
							{t.common.versesCount(shown.length)}
							{shown.length > limit ? ` · ${t.find.showing(limit)}` : ""}
						</span>
					</p>
					{surahs.length > 1 || surah ? (
						<div className="facet-groups">
							<FacetRow label={t.find.surahLabel}>
								{surahs.map((entry) => (
									<Chip
										key={entry.sura}
										on={surah === entry.sura}
										label={formatNumber(entry.sura)}
										arabic={unitName(entry.sura)}
										count={formatNumber(entry.count)}
										onPick={() =>
											update({
												surah: surah === entry.sura ? undefined : entry.sura,
											})
										}
									/>
								))}
							</FacetRow>
						</div>
					) : null}
					{shown.length === 0 ? (
						<p className="hint">{t.common.noVersesMatch}</p>
					) : null}
					<ol className="results">
						{shown.slice(0, limit).map((hit) => (
							<li key={`${hit.sura}:${hit.verse}`}>
								<button
									type="button"
									onClick={() => {
										recordSearch(verseSearchEntry(q));
										openFromResults(q.trim(), () => {
											remember();
											onOpen(hit.sura, hit.verse);
										});
									}}
								>
									<span className="loc">
										{formatNumber(hit.sura)}:{formatNumber(hit.verse)}
									</span>
									<span className="hit-ar" lang="ar" dir="rtl">
										{highlight(hit.arabic, needle)}
									</span>
									<span className="hit-en" lang={translations ? "id" : "en"}>
										{highlight(hit.translation, needle)}
									</span>
								</button>
							</li>
						))}
					</ol>
					{shown.length > limit ? (
						<button
							type="button"
							className="more"
							onClick={() => setLimit((value) => value + PAGE)}
						>
							{t.examples.showMore}
						</button>
					) : null}
				</>
			) : null}
		</div>
	);
}

function FacetRow({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="facet-group">
			<span className="facet-group-label">{label}</span>
			<div className="facets">{children}</div>
		</div>
	);
}

function Chip({
	on,
	label,
	arabic,
	count,
	onPick,
}: {
	on: boolean;
	label: string;
	/** An Arabic name shown after the label, in the Arabic face. */
	arabic?: string;
	count: string;
	onPick: () => void;
}) {
	return (
		<button
			type="button"
			className={on ? "is-on" : ""}
			aria-pressed={on}
			onClick={onPick}
		>
			<span>{label}</span>
			{arabic ? <b lang="ar">{arabic}</b> : null}
			<small>{count}</small>
		</button>
	);
}
