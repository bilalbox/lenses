import { useI18n } from "../lib/i18n/I18nContext";
import {
	clearResultsTrail,
	returnToResults,
	useResultsTrail,
} from "../lib/resultsMemory";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./Icons";

/** In the reader: the way back to the results page the verse was opened from. */
export function BackToResults() {
	const { t, dir } = useI18n();
	const trail = useResultsTrail();
	if (!trail) return null;
	const Back = dir === "rtl" ? ChevronRightIcon : ChevronLeftIcon;

	return (
		<div className="back-to-results">
			<button
				type="button"
				className="back-to-results-open"
				onClick={() => returnToResults(trail.path)}
			>
				<Back aria-hidden="true" />
				<span>{t.history.backTo(trail.label)}</span>
			</button>
			<button
				type="button"
				className="icon-button back-to-results-close"
				aria-label={t.history.dismissAria}
				onClick={clearResultsTrail}
			>
				<CloseIcon />
			</button>
		</div>
	);
}
