/**
 * The quiz page: loads the question pools, runs the quiz session, and hands
 * the active question to its lens view.
 */
import { useCallback, useEffect, useReducer, useRef } from "react";
import type { BalaghaQuestion } from "../lib/balaghaQuiz";
import { useI18n } from "../lib/i18n/I18nContext";
import type { MutashabihQuestion } from "../lib/mutashabihQuiz";
import type { QuizQuestion, SarfQuestion, UsulQuestion } from "../lib/quizBank";
import type { QuizLens } from "../lib/quizCatalog";
import { loadQuizProgress, saveQuizProgress } from "../lib/quizPrefs";
import {
	activeQuestion,
	initQuizSession,
	type QuizSessionEvent,
	type QuizSessionState,
	reduceQuizSession,
} from "../lib/quizSession";
import type { ExampleQuery, Manifest } from "../lib/types";
import { QuizLensSwitcher } from "./QuizChrome";
import { BalaghaLens } from "./quiz/BalaghaLens";
import { IrabLens } from "./quiz/IrabLens";
import { MutashabihLens } from "./quiz/MutashabihLens";
import type { LensProps } from "./quiz/QuizFrame";
import { SarfLens } from "./quiz/SarfLens";
import { UsulLens } from "./quiz/UsulLens";
import { useQuizPools } from "./quiz/useQuizPools";

function isLensEnabled(
	lens: QuizLens,
	usulEnabled: boolean,
	balaghaEnabled: boolean,
): boolean {
	return (
		(lens !== "usul" || usulEnabled) && (lens !== "balagha" || balaghaEnabled)
	);
}

export function QuizScreen({
	manifest,
	initialLens,
	usulQuizEnabled = false,
	balaghaQuizEnabled = false,
	onLensChange,
	onOpenInReader,
	onOpenSearch,
	onOpenSettings,
}: {
	manifest: Manifest;
	initialLens?: QuizLens;
	usulQuizEnabled?: boolean;
	balaghaQuizEnabled?: boolean;
	onLensChange?: (lens: QuizLens) => void;
	onOpenInReader: (sura: number, verse: number, word?: number) => void;
	onOpenSearch?: (seed: Partial<ExampleQuery>) => void;
	onOpenSettings?: () => void;
}) {
	const { t } = useI18n();
	const {
		pools: quizPools,
		status,
		retry,
	} = useQuizPools(manifest, usulQuizEnabled, balaghaQuizEnabled);
	// The reducer reads the pools of the latest render.
	const pools = useRef(quizPools);
	pools.current = quizPools;
	const [session, dispatch] = useReducer(
		(state: QuizSessionState, event: QuizSessionEvent) =>
			reduceQuizSession(state, event, pools.current),
		initialLens,
		(initLens) => {
			const saved = loadQuizProgress();
			const requested = initLens ?? saved.lens;
			const startLens = isLensEnabled(
				requested,
				usulQuizEnabled,
				balaghaQuizEnabled,
			)
				? requested
				: "irab";
			return initQuizSession(startLens, {
				streak: saved.streak,
				score: saved.score,
			});
		},
	);
	const { lens } = session;
	const syncedInitialUrl = useRef(false);

	useEffect(() => {
		if (syncedInitialUrl.current) return;
		syncedInitialUrl.current = true;
		if (!initialLens && onLensChange) onLensChange(lens);
	}, [initialLens, lens, onLensChange]);

	useEffect(() => {
		saveQuizProgress({
			lens: session.lens,
			streak: session.streak,
			score: session.score,
		});
	}, [session.lens, session.streak, session.score]);

	useEffect(() => {
		if (!isLensEnabled(session.lens, usulQuizEnabled, balaghaQuizEnabled)) {
			dispatch({ type: "selectLens", lens: "irab" });
		}
		if (
			initialLens &&
			!isLensEnabled(initialLens, usulQuizEnabled, balaghaQuizEnabled)
		) {
			onLensChange?.("irab");
			return;
		}
		if (
			initialLens &&
			initialLens !== session.lens &&
			isLensEnabled(initialLens, usulQuizEnabled, balaghaQuizEnabled)
		) {
			dispatch({ type: "selectLens", lens: initialLens });
		}
	}, [
		balaghaQuizEnabled,
		initialLens,
		onLensChange,
		session.lens,
		usulQuizEnabled,
	]);
	const targetBtnRef = useRef<HTMLButtonElement | null>(null);
	const ayahBoxRef = useRef<HTMLDivElement | null>(null);
	const availability = status(lens);

	// Always open quiz on a random verse (once curated pools are ready).
	useEffect(() => {
		if (session.seeded || availability !== "ready") return;
		const raf = requestAnimationFrame(() => {
			dispatch({
				type: "seed",
				random: {
					irab: Math.random(),
					sarf: Math.random(),
					mutashabih: Math.random(),
					usul: Math.random(),
					balagha: Math.random(),
				},
			});
		});
		return () => cancelAnimationFrame(raf);
	}, [availability, session.seeded]);

	const question = activeQuestion(session, pools.current);
	const questionId = question?.id;

	useEffect(() => {
		if (questionId || lens) {
			targetBtnRef.current?.scrollIntoView({
				behavior: "smooth",
				block: "nearest",
				inline: "center",
			});
		}
	}, [questionId, lens]);

	const handleSelectLens = (nextLens: QuizLens) => {
		dispatch({ type: "selectLens", lens: nextLens });
		onLensChange?.(nextLens);
	};
	const handleNextRandom = () =>
		dispatch({ type: "next", random: Math.random() });
	const handleSubmit = useCallback(() => dispatch({ type: "submit" }), []);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
				e.preventDefault();
				handleSubmit();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [handleSubmit]);

	useEffect(() => {
		if (lens || questionId) {
			ayahBoxRef.current?.scrollTo({ top: 0 });
		}
	}, [lens, questionId]);

	if (availability === "failed" || availability === "empty") {
		return (
			<section>
				<QuizLensSwitcher
					lens={lens}
					usulEnabled={usulQuizEnabled}
					balaghaEnabled={balaghaQuizEnabled}
					onSelect={handleSelectLens}
				/>
				<div className="banner" role="tabpanel" id="quiz-lens-panel">
					<p role="status">
						{availability === "failed"
							? t.common.quizUnavailable
							: t.common.quizEmpty}
					</p>
					<button type="button" onClick={retry}>
						{t.common.retry}
					</button>
				</div>
			</section>
		);
	}
	if (!session.seeded || !question) {
		return (
			<div className="skeleton page-skeleton" aria-hidden="true">
				<span />
				<span />
				<span />
			</div>
		);
	}

	const shared: Omit<LensProps<never>, "question"> = {
		session,
		dispatch,
		onSubmit: handleSubmit,
		onNext: handleNextRandom,
		onSelectLens: handleSelectLens,
		onOpenInReader,
		onOpenSettings,
		usulEnabled: usulQuizEnabled,
		balaghaEnabled: balaghaQuizEnabled,
		targetBtnRef,
		ayahBoxRef,
	};
	if (lens === "balagha")
		return (
			<BalaghaLens
				{...shared}
				question={question as BalaghaQuestion}
				pool={quizPools.balagha ?? []}
			/>
		);
	if (lens === "usul")
		return <UsulLens {...shared} question={question as UsulQuestion} />;
	if (lens === "mutashabih")
		return (
			<MutashabihLens {...shared} question={question as MutashabihQuestion} />
		);
	if (lens === "irab")
		return <IrabLens {...shared} question={question as QuizQuestion} />;
	return (
		<SarfLens
			{...shared}
			question={question as SarfQuestion}
			onOpenSearch={onOpenSearch}
		/>
	);
}
