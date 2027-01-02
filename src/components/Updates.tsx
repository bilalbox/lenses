import { useState } from "react";
import { useI18n } from "../lib/i18n/I18nContext";
import { UPDATE_TEXT } from "../lib/i18n/locales/update";
import { appUpdates, useUpdateStatus } from "../lib/updates";
import "./updates.css";

/** Says that a newer version is ready. Settings offers the same, for whoever puts this away. */
export function UpdateNotice({ quiet }: { quiet: boolean }) {
	const text = UPDATE_TEXT[useI18n().locale];
	const status = useUpdateStatus();
	const [later, setLater] = useState(false);
	const applying = status === "applying";
	const shown = !quiet && !later && (status === "ready" || applying);

	// The live region is always in the page: one that arrives with its text may not be read out.
	return (
		<section
			className={`update-notice${shown ? " is-shown" : ""}`}
			aria-label={text.section}
		>
			<p role="status">{shown ? text.ready : null}</p>
			{shown ? (
				<div className="update-notice-actions">
					<button
						type="button"
						disabled={applying}
						onClick={() => setLater(true)}
					>
						{text.later}
					</button>
					<button
						type="button"
						className="update-apply"
						disabled={applying}
						onClick={() => appUpdates.apply()}
					>
						{applying ? text.applying : text.apply}
					</button>
				</div>
			) : null}
		</section>
	);
}

/** Which version this is, and a way to look for a newer one. */
export function UpdateSettings() {
	const text = UPDATE_TEXT[useI18n().locale];
	const status = useUpdateStatus();
	const offered = status === "ready" || status === "applying";
	const busy =
		status === "checking" || status === "downloading" || status === "applying";

	return (
		<section className="settings-section">
			<h3>{text.section}</h3>
			<div className="update-row">
				<div>
					<bdi dir="ltr">{__BUILD__}</bdi>
					<p role="status">
						{status === "unavailable" || status === "idle"
							? null
							: text[status]}
					</p>
				</div>
				{status === "unavailable" ? null : (
					<button
						type="button"
						className={offered ? "update-apply" : undefined}
						disabled={busy}
						onClick={() =>
							offered ? appUpdates.apply() : void appUpdates.check()
						}
					>
						{offered ? text.apply : text.check}
					</button>
				)}
			</div>
		</section>
	);
}
