import { useI18n } from "../lib/i18n/I18nContext";
import { ABOUT_TEXT } from "../lib/i18n/locales/about";
import { UPDATE_TEXT } from "../lib/i18n/locales/update";
import type { LibraryProgress } from "../lib/library";
import { DEFAULT_FEEDBACK_EMAIL, feedbackHref } from "../pwakit/feedback";
import { BookIcon } from "./Icons";
import { UpdateRow } from "./Updates";
import "./about.css";

interface Props {
	theme: string;
	library: LibraryProgress | null;
	onClose: () => void;
}

function FeedbackIcon() {
	return (
		<svg
			width="20"
			height="20"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
		</svg>
	);
}

/** Groups Sources, Feedback, Version & Updates, and Privacy under one About heading. */
export function AboutSection({ theme, library, onClose }: Props) {
	const { locale, t } = useI18n();
	const about = ABOUT_TEXT[locale];
	const updateText = UPDATE_TEXT[locale];

	const feedback = feedbackHref(
		{
			app: "lenses",
			appName: "Lenses",
			version: __BUILD__,
			screen: window.location.hash || "#/",
			lang: locale,
			details: {
				Theme: theme,
				Offline: library?.status ?? "unknown",
			},
		},
		{
			online: navigator.onLine,
			words: {
				keep: about.reportKeep,
				write: about.reportWrite,
			},
		},
	);

	return (
		<section className="settings-section">
			<h3>{about.heading}</h3>
			<div className="about-group">
				<button
					type="button"
					className="settings-link-card about-link-button"
					onClick={() => {
						window.location.hash = "#/sources";
						onClose();
					}}
				>
					<div className="settings-link-icon">
						<BookIcon />
					</div>
					<div className="settings-link-content">
						<strong>{t.settings.sourcesLink}</strong>
						<small>{t.settings.sourcesDescription}</small>
					</div>
					<span className="settings-link-arrow" aria-hidden="true">
						›
					</span>
				</button>

				<a
					href={feedback.href}
					className="settings-link-card"
					target={feedback.external ? "_blank" : undefined}
					rel={feedback.external ? "noopener noreferrer" : undefined}
					title={feedback.external ? undefined : DEFAULT_FEEDBACK_EMAIL}
				>
					<div className="settings-link-icon">
						<FeedbackIcon />
					</div>
					<div className="settings-link-content">
						<strong>{about.feedbackTitle}</strong>
						<small>{about.feedbackHint}</small>
					</div>
					<span className="settings-link-arrow" aria-hidden="true">
						{feedback.external ? "↗" : "›"}
					</span>
				</a>

				<div className="about-version">
					<span className="about-version-label">{updateText.section}</span>
					<UpdateRow />
				</div>

				<p className="about-privacy">{about.privacy}</p>
			</div>
		</section>
	);
}
