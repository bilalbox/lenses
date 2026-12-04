import {
	type BalaghaQuestion,
	spotDomainAnswer,
	spotMetaphorTypeAnswer,
} from "./balaghaQuiz";
import type { QuizPools, UsulQuestion } from "./quizBank";
import {
	isPhraseRole,
	type QuizCase,
	type QuizLens,
	type QuizRelation,
	type QuizSign,
	SIGNS_BY_CASE,
} from "./quizCatalog";

export interface IrabDraft {
	relation: QuizRelation | null;
	headWordNum: number | null;
	grammaticalCase: QuizCase | null;
	sign: QuizSign | null;
}

export interface SarfDraft {
	root: string | null;
	wazn: string | null;
	classCode: string | null;
	structureCode: string | null;
}

export interface MutashabihDraft {
	/** Index of the picked wording. */
	wording: number | null;
	/** Number of the picked surah. */
	surah: number | null;
}

export interface UsulDraft {
	pickedWord: number | null;
	dalalah: string | null;
	qarinah: string | null;
	ruling: string | null;
}

export interface BalaghaDraft {
	qarinahWord: number | null;
	subject: string | null;
	image: string | null;
	ground: string | null;
	metType: string | null;
	domainPair: string | null;
}

export interface Drafts {
	irab: IrabDraft;
	sarf: SarfDraft;
	mutashabih: MutashabihDraft;
	usul: UsulDraft;
	balagha: BalaghaDraft;
}

type Questions = { [L in QuizLens]: NonNullable<QuizPools[L]>[number] };

/** A field of one lens's draft; every field is required and graded. */
export type DraftField<L extends QuizLens = QuizLens> = L extends QuizLens
	? keyof Drafts[L] & string
	: never;

export type WizardStep = 1 | 2 | 3 | 4 | 5;

export interface Verdict {
	fields: Partial<Record<DraftField, boolean>>;
	allCorrect: boolean;
}

export interface QuizSessionState {
	lens: QuizLens;
	indices: Record<QuizLens, number>;
	seeded: boolean;
	drafts: Drafts;
	step: WizardStep;
	animDir: "forward" | "backward";
	/** Required fields left empty on the last submit; empty once all are answered. */
	missing: DraftField[];
	/** Set by a complete submit; cleared when the reader edits again. */
	verdict: Verdict | null;
	/** The current question's outcome is already in the score. */
	recorded: boolean;
	streak: number;
	score: { solved: number; attempts: number };
}

export type QuizSessionEvent =
	| { type: "seed"; random: Record<QuizLens, number> }
	/** A lens's pool was rebuilt in a new order: pick its question afresh. */
	| { type: "repool"; lens: QuizLens; random: number }
	| { type: "selectLens"; lens: QuizLens }
	| {
			type: "answer";
			field: DraftField;
			value: string | number;
			/** Advance the wizard to this step after answering. */
			step?: WizardStep;
	  }
	| { type: "goToStep"; step: WizardStep }
	| { type: "submit" }
	| { type: "next"; random: number };

interface LensSpec<L extends QuizLens> {
	fields: DraftField<L>[];
	empty: () => Drafts[L];
	answer: (question: Questions[L]) => Drafts[L];
	/** Drops answers an edit has made impossible, so a later step is asked again. */
	normalize?: (draft: Drafts[L]) => Drafts[L];
	/** The fields this draft must fill before a submit; every field when absent. */
	required?: (draft: Drafts[L], question?: Questions[L]) => DraftField<L>[];
}

/** A jārr-majrūr phrase is answered by its role and mutaʿallaq alone. */
function normalizeIrab(draft: IrabDraft): IrabDraft {
	if (isPhraseRole(draft.relation))
		return { ...draft, grammaticalCase: null, sign: null };
	return draft.grammaticalCase &&
		draft.sign &&
		!SIGNS_BY_CASE[draft.grammaticalCase].includes(draft.sign)
		? { ...draft, sign: null }
		: draft;
}

const LENSES: { [L in QuizLens]: LensSpec<L> } = {
	irab: {
		fields: ["relation", "headWordNum", "grammaticalCase", "sign"],
		empty: () => ({
			relation: null,
			headWordNum: null,
			grammaticalCase: null,
			sign: null,
		}),
		answer: (q) => ({
			relation: q.relation,
			headWordNum: q.headWord.n,
			grammaticalCase: q.grammaticalCase,
			sign: q.sign,
		}),
		normalize: normalizeIrab,
		required: (draft) =>
			isPhraseRole(draft.relation)
				? ["relation", "headWordNum"]
				: ["relation", "headWordNum", "grammaticalCase", "sign"],
	},
	sarf: {
		fields: ["root", "wazn", "classCode", "structureCode"],
		empty: () => ({
			root: null,
			wazn: null,
			classCode: null,
			structureCode: null,
		}),
		answer: (q) => ({
			root: q.rootRaw,
			wazn: q.wazn,
			classCode: q.classCode,
			structureCode: q.structureCode,
		}),
	},
	mutashabih: {
		fields: ["wording", "surah"],
		empty: () => ({ wording: null, surah: null }),
		answer: (q) => ({ wording: q.answer, surah: q.sura }),
	},
	usul: {
		fields: ["pickedWord", "dalalah", "qarinah", "ruling"],
		empty: () => ({
			pickedWord: null,
			dalalah: null,
			qarinah: null,
			ruling: null,
		}),
		answer: (q) => ({
			pickedWord: (q as UsulQuestion).shahid.wordStart,
			dalalah: (q as UsulQuestion).shahid.taxonomyId,
			qarinah: (q as UsulQuestion).shahid.hasQarinahSarifah
				? "SHIFTED"
				: "UNSHIFTED",
			ruling: (q as UsulQuestion).shahid.derivedFiqhRulingAr,
		}),
	},
	balagha: {
		fields: [
			"qarinahWord",
			"subject",
			"image",
			"ground",
			"metType",
			"domainPair",
		],
		empty: () => ({
			qarinahWord: null,
			subject: null,
			image: null,
			ground: null,
			metType: null,
			domainPair: null,
		}),
		answer: (q) => {
			const bq = q as BalaghaQuestion;
			if (bq.item.mode === "spot_qarinah") {
				return {
					qarinahWord: bq.item.qarinaWords[0] ?? null,
					subject: null,
					image: null,
					ground: null,
					metType: spotMetaphorTypeAnswer(bq.item),
					domainPair: spotDomainAnswer(bq.item),
				};
			}
			return {
				qarinahWord: null,
				subject: bq.item.pillars.subject,
				image: bq.item.pillars.image,
				ground: bq.item.pillars.ground,
				metType: bq.item.mainType,
				domainPair: null,
			};
		},
		required: (_draft, q) => {
			const bq = q as BalaghaQuestion | undefined;
			if (bq?.item.mode === "spot_qarinah") {
				return ["qarinahWord", "metType", "domainPair"];
			}
			return ["subject", "image", "ground", "metType"];
		},
	},
};

function emptyDrafts(): Drafts {
	return {
		irab: LENSES.irab.empty(),
		sarf: LENSES.sarf.empty(),
		mutashabih: LENSES.mutashabih.empty(),
		usul: LENSES.usul.empty(),
		balagha: LENSES.balagha.empty(),
	};
}

const MAX_STEP: Record<QuizLens, WizardStep> = {
	irab: 5,
	sarf: 5,
	mutashabih: 3,
	usul: 5,
	balagha: 5,
};

/** Last wizard step: the check step. */
export function maxStep(lens: QuizLens): WizardStep {
	return MAX_STEP[lens];
}

export function initQuizSession(
	initialLens: QuizLens = "irab",
	saved?: Pick<QuizSessionState, "streak" | "score">,
): QuizSessionState {
	return {
		lens: initialLens,
		indices: { irab: 0, sarf: 0, mutashabih: 0, usul: 0, balagha: 0 },
		seeded: false,
		drafts: emptyDrafts(),
		step: 1,
		animDir: "forward",
		missing: [],
		verdict: null,
		recorded: false,
		streak: saved?.streak ?? 0,
		score: saved?.score ? { ...saved.score } : { solved: 0, attempts: 0 },
	};
}

export function activeQuestion(
	state: QuizSessionState,
	pools: QuizPools,
): Questions[QuizLens] | null {
	const pool: Questions[QuizLens][] = (pools[state.lens] ??
		[]) as Questions[QuizLens][];
	if (pool.length === 0) return null;
	return pool[state.indices[state.lens] % pool.length] ?? null;
}

function draftOf(state: QuizSessionState): Record<string, unknown> {
	return state.drafts[state.lens] as unknown as Record<string, unknown>;
}

/** The fields the current draft must fill, which for iʿrāb follow the role picked. */
function requiredFields(
	state: QuizSessionState,
	question?: Questions[QuizLens],
): string[] {
	const spec = LENSES[state.lens] as LensSpec<QuizLens>;
	return spec.required
		? spec.required(state.drafts[state.lens] as never, question as never)
		: spec.fields;
}

/** Fields answered so far, plus the always-filled first step, out of the wizard's steps. */
export function progress(
	state: QuizSessionState,
	question?: Questions[QuizLens],
): {
	filled: number;
	total: number;
} {
	const draft = draftOf(state);
	const fields = requiredFields(state, question);
	return {
		filled: 1 + fields.filter((f) => draft[f] !== null).length,
		total: fields.length + 1,
	};
}

function grade(
	state: QuizSessionState,
	question: Questions[QuizLens],
): Verdict {
	const spec = LENSES[state.lens] as LensSpec<QuizLens>;
	const correct = spec.answer(question as never) as unknown as Record<
		string,
		unknown
	>;
	const draft = draftOf(state);
	const fields: Verdict["fields"] = {};
	for (const field of spec.fields)
		fields[field] = draft[field] === correct[field];
	return { fields, allCorrect: Object.values(fields).every(Boolean) };
}

function record(state: QuizSessionState, won: boolean): QuizSessionState {
	if (state.recorded) return state;
	return {
		...state,
		recorded: true,
		streak: won ? state.streak + 1 : 0,
		score: {
			solved: state.score.solved + (won ? 1 : 0),
			attempts: state.score.attempts + 1,
		},
	};
}

/** Fresh drafts and wizard for a new question or lens; the score carries over. */
function restart(state: QuizSessionState): QuizSessionState {
	return {
		...state,
		drafts: emptyDrafts(),
		step: 1,
		animDir: "forward",
		missing: [],
		verdict: null,
		recorded: false,
	};
}

/** A random question of the current lens from a different ayah when one exists. */
function nextIndex(
	state: QuizSessionState,
	pools: QuizPools,
	random: number,
): number | null {
	const pool: Questions[QuizLens][] = (pools[state.lens] ??
		[]) as Questions[QuizLens][];
	const current = activeQuestion(state, pools);
	if (pool.length <= 1 || !current) return null;
	const elsewhere = pool.filter(
		(q) => q.sura !== current.sura || q.verse.v !== current.verse.v,
	);
	const source = elsewhere.length > 0 ? elsewhere : pool;
	const picked = source[Math.floor(random * source.length)];
	return Math.max(picked ? pool.indexOf(picked) : 0, 0);
}

function pickSeedIndex(
	pools: QuizPools,
	lens: QuizLens,
	randomVal?: number,
): number {
	const len = pools[lens]?.length ?? 0;
	if (len === 0 || typeof randomVal !== "number" || Number.isNaN(randomVal)) {
		return 0;
	}
	return Math.floor(randomVal * len);
}

function repoolIndex(
	pools: QuizPools,
	lens: QuizLens,
	randomVal: number,
): number {
	const len = pools[lens]?.length ?? 0;
	return len > 0 ? Math.floor(randomVal * len) : 0;
}

export function reduceQuizSession(
	state: QuizSessionState,
	event: QuizSessionEvent,
	pools: QuizPools,
): QuizSessionState {
	switch (event.type) {
		case "seed": {
			return {
				...state,
				seeded: true,
				indices: {
					irab: pickSeedIndex(pools, "irab", event.random.irab),
					sarf: pickSeedIndex(pools, "sarf", event.random.sarf),
					mutashabih: pickSeedIndex(
						pools,
						"mutashabih",
						event.random.mutashabih,
					),
					usul: pickSeedIndex(pools, "usul", event.random.usul),
					balagha: pickSeedIndex(pools, "balagha", event.random.balagha),
				},
			};
		}
		case "repool": {
			const indices = {
				...state.indices,
				[event.lens]: repoolIndex(pools, event.lens, event.random),
			};
			const next = { ...state, indices };
			return event.lens === state.lens ? restart(next) : next;
		}
		case "selectLens":
			if (event.lens === state.lens) return state;
			return restart({ ...state, lens: event.lens });
		case "answer": {
			if (!(LENSES[state.lens].fields as string[]).includes(event.field))
				return state;
			const spec = LENSES[state.lens] as LensSpec<QuizLens>;
			const edited = {
				...state.drafts[state.lens],
				[event.field]: event.value,
			} as Drafts[QuizLens];
			const drafts = {
				...state.drafts,
				[state.lens]: spec.normalize ? spec.normalize(edited) : edited,
			};
			return {
				...state,
				drafts,
				missing: [],
				verdict: null,
				...(event.step
					? { step: event.step, animDir: "forward" as const }
					: {}),
			};
		}
		case "goToStep": {
			const current = state.verdict ? maxStep(state.lens) : state.step;
			const reopen = state.verdict !== null && event.step < maxStep(state.lens);
			return {
				...state,
				step: event.step,
				animDir: event.step >= current ? "forward" : "backward",
				verdict: reopen ? null : state.verdict,
			};
		}
		case "submit": {
			const question = activeQuestion(state, pools);
			if (!question) return state;
			const draft = draftOf(state);
			const missing = requiredFields(state, question).filter(
				(f) => draft[f] === null,
			) as DraftField[];
			if (missing.length > 0) return { ...state, missing, verdict: null };
			const verdict = grade(state, question);
			return record({ ...state, missing: [], verdict }, verdict.allCorrect);
		}
		case "next": {
			const index = nextIndex(state, pools, event.random);
			if (index === null) return state;
			return restart({
				...state,
				indices: { ...state.indices, [state.lens]: index },
			});
		}
	}
}
