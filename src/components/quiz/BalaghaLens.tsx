import { useMemo } from "react";
import {
	type BalaghaQuestion,
	makeDomainChoices,
	makePillarChoices,
	makeTypeChoices,
	spotDomainAnswer,
	spotMetaphorTypeAnswer,
} from "../../lib/balaghaQuiz";
import { useI18n } from "../../lib/i18n/I18nContext";
import { findVerse, useLayer } from "../../lib/layers";
import type {
	BalaghaDraft,
	QuizSessionEvent,
	Verdict,
} from "../../lib/quizSession";
import type { Verse } from "../../lib/types";
import type { QuizCrumb } from "../QuizChrome";
import {
	currentStep,
	type LensProps,
	missingLabels,
	QuizFrame,
} from "./QuizFrame";
import {
	ChoiceList,
	RevealCard,
	StepBody,
	SubmitBar,
	VerdictChip,
} from "./QuizParts";

function BalaghaAyahWords({
	q,
	verse,
	step,
	qarinahWord,
	onSelectQarinahWord,
}: {
	q: BalaghaQuestion;
	verse: Verse;
	step: number;
	qarinahWord: number | null;
	onSelectQarinahWord: (wordNum: number) => void;
}) {
	const words = verse.w;
	const item = q.item;
	const targetSet = new Set(
		item.mode === "spot_qarinah" ? item.metWords : item.spanWords,
	);
	const qarinaSet =
		item.mode === "spot_qarinah"
			? new Set(item.qarinaWords)
			: new Set<number>();

	if (!words || words.length === 0) {
		return (
			<span className="quiz-word is-target" lang="ar">
				{item.mode === "spot_qarinah" ? item.metSpan : item.segment}
			</span>
		);
	}

	const isSpotStep = item.mode === "spot_qarinah" && step === 1;

	return (
		<>
			{words.map((w) => {
				const isTarget = targetSet.has(w.n);
				const isQarina = qarinaSet.has(w.n);
				const isPicked = qarinahWord === w.n;
				let cls = "quiz-word";
				if (isTarget) cls += " is-target";
				if (isSpotStep) {
					if (!isTarget) cls += " is-clickable-token";
					if (isPicked) cls += isQarina ? " is-correct" : " is-incorrect";
				} else if (item.mode === "spot_qarinah" && step >= 4 && isQarina) {
					cls += " is-correct";
				}

				if (isSpotStep && !isTarget) {
					return (
						<button
							key={w.n}
							type="button"
							className={cls}
							onClick={() => onSelectQarinahWord(w.n)}
						>
							{w.a}
						</button>
					);
				}
				return (
					<span key={w.n} className={cls}>
						{w.a}
					</span>
				);
			})}
		</>
	);
}

function buildBalaghaCrumbs(
	isSpot: boolean,
	draft: BalaghaDraft,
	verdict: Verdict | null,
	t: ReturnType<typeof useI18n>["t"],
): QuizCrumb[] {
	const checkCrumb = (stepNum: 4 | 5): QuizCrumb => ({
		stepNum,
		label: t.quiz.stepCheckCrumb,
		filled: verdict !== null,
	});
	if (isSpot) {
		return [
			{
				stepNum: 1,
				label:
					draft.qarinahWord !== null
						? `#${draft.qarinahWord}`
						: t.quiz.balagha.stepQarinahCrumb,
				filled: draft.qarinahWord !== null,
			},
			{
				stepNum: 2,
				label: draft.metType ?? t.quiz.balagha.stepTypeCrumb,
				isAr: draft.metType !== null,
				filled: draft.metType !== null,
			},
			{
				stepNum: 3,
				label: draft.domainPair ?? t.quiz.balagha.stepDomainCrumb,
				filled: draft.domainPair !== null,
			},
			checkCrumb(4),
		];
	}
	const pillarSteps = [
		{ val: draft.subject, fallback: t.quiz.balagha.stepSubjectCrumb },
		{ val: draft.image, fallback: t.quiz.balagha.stepImageCrumb },
		{ val: draft.ground, fallback: t.quiz.balagha.stepGroundCrumb },
		{ val: draft.metType, fallback: t.quiz.balagha.stepTypeCrumb },
	];
	return [
		...pillarSteps.map((s, idx) => ({
			stepNum: (idx + 1) as 1 | 2 | 3 | 4,
			label: s.val ?? s.fallback,
			isAr: s.val !== null,
			filled: s.val !== null,
		})),
		checkCrumb(5),
	];
}

interface BalaghaStepProps {
	q: BalaghaQuestion;
	step: number;
	draft: BalaghaDraft;
	verdict: Verdict | null;
	missing: string[];
	pool: BalaghaQuestion[];
	dispatch: React.Dispatch<QuizSessionEvent>;
	onSubmit: () => void;
	onNext: () => void;
}

function SpotQarinahBody({
	q,
	step,
	draft,
	verdict,
	missing,
	pool,
	dispatch,
	onSubmit,
	onNext,
}: BalaghaStepProps) {
	const { t } = useI18n();
	const typeChoices = useMemo(() => makeTypeChoices(q, pool), [q, pool]);
	const domainChoices = useMemo(
		() =>
			q.item.mode === "spot_qarinah" ? makeDomainChoices(q.item, pool) : [],
		[q.item, pool],
	);

	if (q.item.mode !== "spot_qarinah") return null;

	if (step === 1) {
		return (
			<StepBody>
				<p className="quiz-wizard-eyebrow">{t.quiz.balagha.modeQarinah}</p>
				<h2 className="quiz-wizard-question">
					{t.quiz.balagha.spotQarinahPrompt}
				</h2>
				<p className="quiz-muted-hint">{t.quiz.balagha.spotQarinahHint}</p>
				<p className="quiz-muted-hint" dir="rtl" lang="ar">
					المجاز: <strong>{q.item.metSpan}</strong>
				</p>
			</StepBody>
		);
	}
	if (step === 2) {
		return (
			<StepBody>
				<p className="quiz-wizard-eyebrow">{t.quiz.balagha.stepTypeCrumb}</p>
				<h2 className="quiz-wizard-question">
					{t.quiz.balagha.metaphorTypePrompt}
				</h2>
				<ChoiceList
					choices={typeChoices}
					value={draft.metType}
					onPick={(val) =>
						dispatch({ type: "answer", field: "metType", value: val, step: 3 })
					}
				/>
			</StepBody>
		);
	}
	if (step === 3) {
		return (
			<StepBody>
				<p className="quiz-wizard-eyebrow">{t.quiz.balagha.stepDomainCrumb}</p>
				<h2 className="quiz-wizard-question">{t.quiz.balagha.domainPrompt}</h2>
				<ChoiceList
					choices={domainChoices}
					value={draft.domainPair}
					onPick={(val) =>
						dispatch({
							type: "answer",
							field: "domainPair",
							value: val,
							step: 4,
						})
					}
				/>
			</StepBody>
		);
	}
	return (
		<StepBody>
			<p className="quiz-wizard-eyebrow">{t.quiz.reviewEyebrow}</p>
			<h2 className="quiz-wizard-question">{t.quiz.balagha.reviewTitle}</h2>
			{!verdict ? (
				<SubmitBar
					missing={missing}
					label={t.quiz.balagha.submitButton}
					onSubmit={onSubmit}
				/>
			) : (
				<RevealCard
					correct={verdict.allCorrect}
					title={t.quiz.balagha.reviewTitle}
					onNext={onNext}
					chips={
						<>
							<VerdictChip
								ok={Boolean(verdict.fields.qarinahWord)}
								picked={
									draft.qarinahWord !== null ? `#${draft.qarinahWord}` : null
								}
								answer={q.item.qarinaSpan}
							/>
							<VerdictChip
								ok={Boolean(verdict.fields.metType)}
								picked={draft.metType}
								answer={spotMetaphorTypeAnswer(q.item)}
							/>
							<VerdictChip
								ok={Boolean(verdict.fields.domainPair)}
								picked={draft.domainPair}
								answer={spotDomainAnswer(q.item)}
							/>
						</>
					}
					prose={
						<p>
							<strong>المجاز:</strong> {q.item.metSpan} ·{" "}
							<strong>القرينة:</strong> {q.item.qarinaSpan}
						</p>
					}
				/>
			)}
		</StepBody>
	);
}

function MapPillarsBody({
	q,
	step,
	draft,
	verdict,
	missing,
	pool,
	dispatch,
	onSubmit,
	onNext,
}: BalaghaStepProps) {
	const { t } = useI18n();
	const typeChoices = useMemo(() => makeTypeChoices(q, pool), [q, pool]);
	const subjectChoices = useMemo(
		() =>
			q.item.mode === "map_pillars"
				? makePillarChoices(q.item, "subject", pool)
				: [],
		[q.item, pool],
	);
	const imageChoices = useMemo(
		() =>
			q.item.mode === "map_pillars"
				? makePillarChoices(q.item, "image", pool)
				: [],
		[q.item, pool],
	);
	const groundChoices = useMemo(
		() =>
			q.item.mode === "map_pillars"
				? makePillarChoices(q.item, "ground", pool)
				: [],
		[q.item, pool],
	);

	if (q.item.mode !== "map_pillars") return null;

	const stepConfigs = [
		{
			s: 1,
			eyebrow: t.quiz.balagha.stepSubjectCrumb,
			question: t.quiz.balagha.mapSubjectPrompt,
			choices: subjectChoices,
			value: draft.subject,
			field: "subject" as const,
			nextStep: 2 as const,
		},
		{
			s: 2,
			eyebrow: t.quiz.balagha.stepImageCrumb,
			question: t.quiz.balagha.mapImagePrompt,
			choices: imageChoices,
			value: draft.image,
			field: "image" as const,
			nextStep: 3 as const,
		},
		{
			s: 3,
			eyebrow: t.quiz.balagha.stepGroundCrumb,
			question: t.quiz.balagha.mapGroundPrompt,
			choices: groundChoices,
			value: draft.ground,
			field: "ground" as const,
			nextStep: 4 as const,
		},
		{
			s: 4,
			eyebrow: t.quiz.balagha.stepTypeCrumb,
			question: t.quiz.balagha.mapTypePrompt,
			choices: typeChoices,
			value: draft.metType,
			field: "metType" as const,
			nextStep: 5 as const,
		},
	];

	const active = stepConfigs.find((c) => c.s === step);
	if (active) {
		return (
			<StepBody>
				<p className="quiz-wizard-eyebrow">{active.eyebrow}</p>
				<h2 className="quiz-wizard-question">{active.question}</h2>
				<ChoiceList
					choices={active.choices}
					value={active.value}
					onPick={(val) =>
						dispatch({
							type: "answer",
							field: active.field,
							value: val,
							step: active.nextStep,
						})
					}
				/>
			</StepBody>
		);
	}

	return (
		<StepBody>
			<p className="quiz-wizard-eyebrow">{t.quiz.reviewEyebrow}</p>
			<h2 className="quiz-wizard-question">{t.quiz.balagha.reviewTitle}</h2>
			{!verdict ? (
				<SubmitBar
					missing={missing}
					label={t.quiz.balagha.submitButton}
					onSubmit={onSubmit}
				/>
			) : (
				<RevealCard
					correct={verdict.allCorrect}
					title={t.quiz.balagha.reviewTitle}
					onNext={onNext}
					chips={
						<>
							<VerdictChip
								ok={Boolean(verdict.fields.subject)}
								picked={draft.subject}
								answer={q.item.pillars.subject}
							/>
							<VerdictChip
								ok={Boolean(verdict.fields.image)}
								picked={draft.image}
								answer={q.item.pillars.image}
							/>
							<VerdictChip
								ok={Boolean(verdict.fields.ground)}
								picked={draft.ground}
								answer={q.item.pillars.ground}
							/>
							<VerdictChip
								ok={Boolean(verdict.fields.metType)}
								picked={draft.metType}
								answer={q.item.mainType}
							/>
						</>
					}
					prose={
						<p>
							<strong>الأداة / المستعار:</strong> {q.item.pillars.tool}
						</p>
					}
				/>
			)}
		</StepBody>
	);
}

export function BalaghaLens(
	props: LensProps<BalaghaQuestion> & { pool: BalaghaQuestion[] },
) {
	const {
		session,
		question: q,
		dispatch,
		pool,
		onSubmit,
		onNext,
		onOpenInReader,
	} = props;
	const { t } = useI18n();
	const draft = session.drafts.balagha;
	const isSpot = q.item.mode === "spot_qarinah";
	const rawStep = currentStep(session);
	const step = isSpot && session.verdict ? 4 : rawStep;

	const needSurah = q.verse.w.length === 0;
	const { data: surahData } = useLayer("surah", q.sura, { enabled: needSurah });
	const resolvedVerse = useMemo(() => {
		if (q.verse.w.length > 0) return q.verse;
		return (surahData ? findVerse(surahData, q.verse.v) : undefined) ?? q.verse;
	}, [q.verse, surahData]);

	const crumbs = buildBalaghaCrumbs(isSpot, draft, session.verdict, t);
	const missing = missingLabels(session, {
		qarinahWord: t.quiz.balagha.stepQarinahCrumb,
		subject: t.quiz.balagha.stepSubjectCrumb,
		image: t.quiz.balagha.stepImageCrumb,
		ground: t.quiz.balagha.stepGroundCrumb,
		metType: t.quiz.balagha.stepTypeCrumb,
		domainPair: t.quiz.balagha.stepDomainCrumb,
	});

	const handleSelectQarinahWord = (wordNum: number) => {
		if (q.item.mode !== "spot_qarinah") return;
		const normalized = q.item.qarinaWords.includes(wordNum)
			? (q.item.qarinaWords[0] ?? wordNum)
			: wordNum;
		dispatch({
			type: "answer",
			field: "qarinahWord",
			value: normalized,
			step: 2,
		});
	};

	return (
		<QuizFrame
			balaghaQuestion={q}
			lens="balagha"
			questionKey={q.id}
			props={props as LensProps<unknown>}
			crumbs={crumbs}
			picking={isSpot && step === 1}
			place={{
				name: q.suraName,
				phonetic: q.suraPhonetic,
				sura: q.sura,
				verse: q.verse.v,
			}}
			onOpenReader={() => onOpenInReader(q.sura, q.verse.v)}
			ayah={
				<BalaghaAyahWords
					q={q}
					verse={resolvedVerse}
					step={step}
					qarinahWord={draft.qarinahWord}
					onSelectQarinahWord={handleSelectQarinahWord}
				/>
			}
		>
			{isSpot ? (
				<SpotQarinahBody
					q={q}
					step={step}
					draft={draft}
					verdict={session.verdict}
					missing={missing}
					pool={pool}
					dispatch={dispatch}
					onSubmit={onSubmit}
					onNext={onNext}
				/>
			) : (
				<MapPillarsBody
					q={q}
					step={step}
					draft={draft}
					verdict={session.verdict}
					missing={missing}
					pool={pool}
					dispatch={dispatch}
					onSubmit={onSubmit}
					onNext={onNext}
				/>
			)}
		</QuizFrame>
	);
}
