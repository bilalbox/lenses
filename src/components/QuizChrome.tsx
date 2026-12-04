/** Quiz chrome shared by every lens: lens tabs, the ayah's place, and the step rail. */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { openingPath } from "../lib/home";
import { useI18n } from "../lib/i18n/I18nContext";
import { surahLabel } from "../lib/manifest";
import { getLensLabel, type QuizLens } from "../lib/quizCatalog";
import type { QuizSessionState, WizardStep } from "../lib/quizSession";
import { useSheetDrag } from "../lib/useSheetGestures";
import {
	CheckIcon,
	ChevronDownIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	CloseIcon,
	GearIcon,
} from "./Icons";

export const LENS_ORDER: QuizLens[] = [
	"irab",
	"sarf",
	"mutashabih",
	"balagha",
	"usul",
];

function visibleLenses(
	usulEnabled: boolean,
	balaghaEnabled: boolean,
): QuizLens[] {
	return LENS_ORDER.filter(
		(l) => (l !== "usul" || usulEnabled) && (l !== "balagha" || balaghaEnabled),
	);
}

function isPointerOutsideDialog(
	event: PointerEvent,
	dialog: HTMLDialogElement,
) {
	const rect = dialog.getBoundingClientRect();
	return (
		event.clientX < rect.left ||
		event.clientX > rect.right ||
		event.clientY < rect.top ||
		event.clientY > rect.bottom
	);
}

function QuizLensSheet({
	open,
	lens,
	usulEnabled = false,
	balaghaEnabled = false,
	onSelect,
	onClose,
}: {
	open: boolean;
	lens: QuizLens;
	usulEnabled?: boolean;
	balaghaEnabled?: boolean;
	onSelect: (lens: QuizLens) => void;
	onClose: () => void;
}) {
	const { locale, t } = useI18n();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const handleDrag = useSheetDrag(dialogRef, {
		onDismiss: () => dialogRef.current?.close(),
		onTap: () => dialogRef.current?.close(),
	});

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		dialog.setAttribute("closedby", "any");

		const onNativeClose = () => onClose();
		dialog.addEventListener("close", onNativeClose);

		if ("closedBy" in HTMLDialogElement.prototype) {
			return () => dialog.removeEventListener("close", onNativeClose);
		}

		// Safari lacks closedby="any"; require both press and release outside.
		let pressedOutside = false;
		const onPointerDown = (event: PointerEvent) => {
			pressedOutside = isPointerOutsideDialog(event, dialog);
		};
		const onPointerUp = (event: PointerEvent) => {
			if (pressedOutside && isPointerOutsideDialog(event, dialog)) {
				dialog.close();
			}
			pressedOutside = false;
		};
		dialog.addEventListener("pointerdown", onPointerDown);
		dialog.addEventListener("pointerup", onPointerUp);
		return () => {
			dialog.removeEventListener("close", onNativeClose);
			dialog.removeEventListener("pointerdown", onPointerDown);
			dialog.removeEventListener("pointerup", onPointerUp);
		};
	}, [onClose]);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (open) {
			dialog.style.transform = "";
			dialog.style.transition = "";
			delete dialog.dataset.dragDismissed;
			if (!dialog.open) dialog.showModal();
		} else if (dialog.open) {
			dialog.close();
		}
	}, [open]);

	const closeSheet = () => dialogRef.current?.close();

	return (
		<dialog
			ref={dialogRef}
			className="quiz-lens-sheet"
			aria-labelledby="quiz-lens-sheet-title"
		>
			<button
				type="button"
				className="sheet-handle quiz-lens-sheet-handle"
				aria-label={t.settings.closeAria}
				{...handleDrag}
			/>
			<header className="quiz-lens-sheet-head">
				<h1 id="quiz-lens-sheet-title" className="quiz-lens-sheet-title">
					{t.quiz.chooseLensTitle}
				</h1>
				<button
					type="button"
					className="icon-button sheet-close"
					onClick={closeSheet}
					aria-label={t.settings.closeAria}
				>
					<CloseIcon />
				</button>
			</header>
			<div className="quiz-lens-sheet-list">
				{visibleLenses(usulEnabled, balaghaEnabled).map((l) => {
					const info = getLensLabel(l, locale);
					const active = lens === l;
					return (
						<button
							key={l}
							type="button"
							// biome-ignore lint/a11y/noAutofocus: focus active lens option when modal sheet opens
							autoFocus={active}
							aria-pressed={active}
							className={`quiz-lens-option${active ? " is-active" : ""}`}
							onClick={() => {
								onSelect(l);
								closeSheet();
							}}
						>
							<span className="quiz-lens-badge" lang="ar">
								{info.badge}
							</span>
							<span className="quiz-lens-option-title">{info.title}</span>
							{active ? <CheckIcon className="quiz-lens-option-check" /> : null}
						</button>
					);
				})}
			</div>
			<nav className="quiz-lens-sheet-nav" aria-label={t.common.appName}>
				<a href={`#${openingPath()}`} onClick={closeSheet}>
					{t.quiz.readerNav}
				</a>
				<a href="#/surahs" onClick={closeSheet}>
					{t.common.surahsNav}
				</a>
				<a href="#/search" onClick={closeSheet}>
					{t.common.examplesNav}
				</a>
			</nav>
		</dialog>
	);
}

/** Compact mobile app bar: reader back link, lens picker pill, settings, and progress hairline. */
export function QuizAppBar({
	lens,
	filled,
	total,
	usulEnabled = false,
	balaghaEnabled = false,
	onSelectLens,
	onOpenSettings,
}: {
	lens: QuizLens;
	filled: number;
	total: number;
	usulEnabled?: boolean;
	balaghaEnabled?: boolean;
	onSelectLens: (lens: QuizLens) => void;
	onOpenSettings?: () => void;
}) {
	const { locale, dir, t } = useI18n();
	const [sheetOpen, setSheetOpen] = useState(false);
	const info = getLensLabel(lens, locale);
	const pct = Math.round((filled / Math.max(total, 1)) * 100);

	return (
		<>
			<header className="quiz-appbar">
				<a
					href={`#${openingPath()}`}
					className="icon-button quiz-appbar-exit"
					aria-label={t.quiz.exitToReaderAria}
				>
					{dir === "rtl" ? <ChevronRightIcon /> : <ChevronLeftIcon />}
				</a>
				<button
					type="button"
					className="quiz-lens-pill"
					aria-haspopup="dialog"
					aria-expanded={sheetOpen}
					aria-label={`${t.quiz.switchLensAria}: ${info.title}`}
					onClick={() => setSheetOpen(true)}
				>
					<span className="quiz-lens-badge" lang="ar">
						{info.badge}
					</span>
					<span className="quiz-lens-pill-title">{info.title}</span>
					<ChevronDownIcon className="quiz-lens-pill-chevron" />
				</button>
				{onOpenSettings ? (
					<button
						type="button"
						className="icon-button quiz-appbar-settings"
						onClick={onOpenSettings}
						aria-label={t.settings.buttonAria}
					>
						<GearIcon />
					</button>
				) : (
					<span aria-hidden="true" />
				)}
				<div className="quiz-appbar-progress" aria-hidden="true">
					<div className="quiz-progress-fill" style={{ width: `${pct}%` }} />
				</div>
			</header>
			<QuizLensSheet
				open={sheetOpen}
				lens={lens}
				usulEnabled={usulEnabled}
				balaghaEnabled={balaghaEnabled}
				onSelect={onSelectLens}
				onClose={() => setSheetOpen(false)}
			/>
		</>
	);
}

export function QuizLensSwitcher({
	lens,
	usulEnabled = false,
	balaghaEnabled = false,
	onSelect,
}: {
	lens: QuizLens;
	usulEnabled?: boolean;
	balaghaEnabled?: boolean;
	onSelect: (lens: QuizLens) => void;
}) {
	const { locale, t } = useI18n();
	return (
		<div
			className="quiz-lens-switcher"
			role="tablist"
			aria-label={t.quiz.lensesAria}
		>
			{visibleLenses(usulEnabled, balaghaEnabled).map((l) => {
				const info = getLensLabel(l, locale);
				const active = lens === l;
				return (
					<button
						key={l}
						id={`quiz-lens-tab-${l}`}
						type="button"
						role="tab"
						aria-selected={active}
						aria-controls="quiz-lens-panel"
						className={`quiz-lens-tab${active ? " is-active" : ""}`}
						onClick={() => onSelect(l)}
					>
						<span className="quiz-lens-badge" lang="ar">
							{info.badge}
						</span>
						<span className="quiz-lens-title">{info.title}</span>
					</button>
				);
			})}
		</div>
	);
}

/** The ayah's place under the verse, doubling as the link into the reader. */
export function QuizPlace({
	place,
	onOpenReader,
}: {
	place: { name: string; phonetic: string; sura: number; verse: number };
	onOpenReader: () => void;
}) {
	const { locale, t, formatNumber } = useI18n();
	const label = t.quiz.openReader(place.sura, place.verse);
	return (
		<button
			type="button"
			className="quiz-wizard-place"
			onClick={onOpenReader}
			title={label}
			aria-label={label}
		>
			<span className="quiz-wizard-ref">
				{surahLabel(place, locale)} {formatNumber(place.sura)}:
				{formatNumber(place.verse)}
			</span>
			<span aria-hidden="true">↗</span>
		</button>
	);
}

export interface QuizCrumb {
	stepNum: WizardStep;
	label: string;
	isAr?: boolean;
	filled: boolean;
}

/** One tappable dot per step; the active one spells out its label, the last is the check step. */
function QuizSteps({
	crumbs,
	activeStep,
	onGoTo,
}: {
	crumbs: QuizCrumb[];
	activeStep: WizardStep;
	onGoTo: (step: WizardStep) => void;
}) {
	const { t, formatNumber } = useI18n();
	return (
		<div
			className="quiz-wizard-breadcrumbs"
			role="tablist"
			aria-label={t.quiz.stepsAria}
		>
			{crumbs.map((b, idx) => (
				<button
					key={b.stepNum}
					id={`quiz-step-tab-${b.stepNum}`}
					type="button"
					role="tab"
					aria-selected={activeStep === b.stepNum}
					aria-controls="quiz-step-panel"
					title={b.label}
					className={`quiz-crumb ${activeStep === b.stepNum ? "is-active" : ""} ${b.filled ? "is-filled" : ""}`}
					onClick={() => onGoTo(b.stepNum)}
				>
					<span className="quiz-crumb-num">
						{idx === crumbs.length - 1 ? "✓" : formatNumber(idx + 1)}
					</span>
					<span className="quiz-crumb-text" lang={b.isAr ? "ar" : undefined}>
						{b.label}
					</span>
				</button>
			))}
		</div>
	);
}

/** Streak, and solved / attempts once there is an attempt. */
function QuizScore({
	session,
}: {
	session: Pick<QuizSessionState, "streak" | "score">;
}) {
	const { t, formatNumber } = useI18n();
	const { streak, score } = session;
	return (
		<span className="quiz-wizard-score">
			<span className="quiz-wizard-stat" title={t.quiz.streakLabel}>
				<strong>{formatNumber(streak)}</strong>
				<small>{t.quiz.streakLabel}</small>
			</span>
			{score.attempts > 0 ? (
				<span className="quiz-wizard-stat" title={t.quiz.scoreLabel}>
					<strong>
						{formatNumber(score.solved)}
						<span className="quiz-stat-sep">/</span>
						{formatNumber(score.attempts)}
					</strong>
				</span>
			) : null}
		</span>
	);
}

/** The single control row above each step: step dots, score and skip, with progress ruled under it. */
export function QuizRail({
	crumbs,
	filled,
	total,
	activeStep,
	onGoTo,
	session,
	onSkip,
}: {
	crumbs: QuizCrumb[];
	filled: number;
	total: number;
	activeStep: WizardStep;
	onGoTo: (step: WizardStep) => void;
	session: Pick<QuizSessionState, "streak" | "score">;
	onSkip: () => void;
}) {
	const { t } = useI18n();
	return (
		<div className="quiz-wizard-rail">
			<QuizSteps crumbs={crumbs} activeStep={activeStep} onGoTo={onGoTo} />
			<div className="quiz-wizard-stats">
				<QuizScore session={session} />
				<button type="button" className="quiz-wizard-skip" onClick={onSkip}>
					{t.quiz.skipButton}
				</button>
			</div>
			<div className="quiz-progress-track" aria-hidden="true">
				<div
					className="quiz-progress-fill"
					style={{ width: `${Math.round((filled / total) * 100)}%` }}
				/>
			</div>
		</div>
	);
}

/** The question text with each occurrence of `focus` (the word being asked about) set apart. */
function emphasize(text: string, focus: string | undefined): ReactNode {
	if (!focus || !text.includes(focus)) return text;
	return text.split(focus).flatMap((part, i) =>
		i === 0
			? [part]
			: [
					<span key={i} className="quiz-question-focus" lang="ar">
						{focus}
					</span>,
					part,
				],
	);
}

/** A step's question, set large so it reads before the options under it. */
export function QuizStepHead({
	title,
	focus,
	hint,
	backLabel,
	onBack,
}: {
	title: string;
	/** Arabic word in `title` to emphasize. */
	focus?: string;
	hint?: string;
	backLabel?: string;
	onBack?: () => void;
}) {
	return (
		<header className="quiz-wizard-step-head">
			<h2 className="quiz-question">{emphasize(title, focus)}</h2>
			{onBack ? (
				<button type="button" className="quiz-back-link" onClick={onBack}>
					{backLabel}
				</button>
			) : null}
			{hint ? <p className="quiz-wizard-subprompt">{hint}</p> : null}
		</header>
	);
}
