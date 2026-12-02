import { useI18n } from "../lib/i18n/I18nContext";
import {
	clearSearchHistory,
	removeSearch,
	type SearchEntry,
	type SearchKind,
} from "../lib/searchHistory";
import { useSearchHistory } from "../lib/useSearchHistory";
import { CloseIcon } from "./Icons";

interface Props {
	/** Only this kind of search; all kinds when omitted. */
	kind?: SearchKind;
	/** At most this many rows. */
	limit?: number;
	className?: string;
	onPick: (entry: SearchEntry) => void;
}

/** Saved searches, newest first, each reopenable or removable; nothing when there are none. */
export function RecentSearches({ kind, limit, className, onPick }: Props) {
	const { t } = useI18n();
	const all = useSearchHistory();
	const entries = (
		kind ? all.filter((entry) => entry.kind === kind) : all
	).slice(0, limit);
	if (!entries.length) return null;
	const titleId = `recent-${kind ?? "all"}-title`;

	return (
		<section
			className={`recent-searches${className ? ` ${className}` : ""}`}
			aria-labelledby={titleId}
		>
			<header className="recent-head">
				<h2 id={titleId}>{t.history.title}</h2>
				<button
					type="button"
					className="recent-clear"
					onClick={() => clearSearchHistory(kind)}
				>
					{t.history.clearAll}
				</button>
			</header>
			<ul>
				{entries.map((entry) => (
					<li key={entry.key}>
						<button
							type="button"
							className="recent-open"
							onClick={() => onPick(entry)}
						>
							{kind ? null : (
								<span className="recent-kind">
									{entry.kind === "find"
										? t.history.kindVerses
										: t.common.examplesNav}
								</span>
							)}
							<bdi className="recent-label">{entry.label}</bdi>
						</button>
						<button
							type="button"
							className="icon-button recent-remove"
							aria-label={t.history.removeAria(entry.label)}
							onClick={() => removeSearch(entry.key)}
						>
							<CloseIcon />
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
