import type { Manifest } from "../types";

export type Locale = "en" | "ar" | "id";
export type Direction = "ltr" | "rtl";

export interface LocaleInfo {
	code: Locale;
	label: string; // Autonym: "English", "العربية", "Bahasa Indonesia"
	dir: Direction;
}

export const LOCALES: Record<Locale, LocaleInfo> = {
	en: { code: "en", label: "English", dir: "ltr" },
	ar: { code: "ar", label: "العربية", dir: "rtl" },
	id: { code: "id", label: "Bahasa Indonesia", dir: "ltr" },
};

export interface SourceItemTranslation {
	title?: string;
	attribution?: string;
	description?: string;
	license?: string;
}

export interface Translations {
	common: {
		/** The wordmark: one name, in the interface language. */
		appName: string;
		searchPlaceholder: string;
		searchAria: string;
		closeSearchAria: string;
		versesCount: (count: number) => string;
		noVersesMatch: string;
		/** Header search row that opens the full results page. */
		seeAll: string;
		surahsNav: string;
		examplesNav: string;
		quizNav: string;
		previous: string;
		next: string;
		search: string;
		retry: string;
		offlineIncomplete: string;
		invalidVerse: string;
		quizUnavailable: string;
		quizEmpty: string;
		offlineReady: string;
		savingOffline: (done: number, total: number) => string;
		chapterAndVerse: string;
		open: string;
		verse: string;
		tafsirCenterSource: string;
		corpusSource: string;
	};
	quiz: {
		pageTitle: string;
		lensesAria: string;
		chooseLensTitle: string;
		switchLensAria: string;
		exitToReaderAria: string;
		readerNav: string;
		stepsAria: string;
		streakLabel: string;
		scoreLabel: string;
		skipButton: string;
		openReader: (sura: number, verse: number) => string;
		stepRoleCrumb: string;
		stepCaseCrumb: string;
		stepSignCrumb: string;
		stepCheckCrumb: string;
		fieldRoot: string;
		fieldWazn: string;
		fieldClass: string;
		fieldStructure: string;
		targetBadge: string;
		headBadge: string;
		legendTarget: (wordAr: string) => string;
		legendHead: (roleLabel: string, wordAr: string) => string;
		pickGovernorHint: string;
		step1Eyebrow: string;
		step1Question: (wordAr: string) => string;
		step2Eyebrow: (govLabel: string) => string;
		step2Question: (govAr: string, wordAr: string) => string;
		step3Eyebrow: string;
		step3Question: (wordAr: string) => string;
		step4Eyebrow: string;
		step4Question: (wordAr: string) => string;
		step5Eyebrow: string;
		step5Title: (wordAr: string) => string;
		backButton: string;
		editButton: string;
		submitButton: string;
		nextButton: string;
		exactMatchEyebrow: string;
		reviewEyebrow: string;
		classicalHeading: (wordAr: string) => string;
		formulaEditHint: string;
		incompleteAlert: string;
		mutashabih: {
			fieldWording: string;
			fieldSurah: string;
			wordingQuestion: string;
			wordingHint: string;
			noWord: string;
			surahQuestion: string;
			reviewTitle: string;
			submitButton: string;
			placesHeading: string;
			thisAyah: string;
			dabtHeading: string;
			tawjihHeading: string;
		};
		sarf: {
			rootQuestion: (wordAr: string) => string;
			waznQuestion: (wordAr: string) => string;
			verbClassQuestion: (wordAr: string) => string;
			nounClassQuestion: (wordAr: string) => string;
			verbStructureQuestion: (wordAr: string) => string;
			nounStructureQuestion: (wordAr: string) => string;
			reviewTitle: (wordAr: string) => string;
			submitButton: string;
			revealHeading: (wordAr: string) => string;
			rootInExamples: (root: string) => string;
		};
		balagha: {
			modeAll: string;
			modeQarinah: string;
			modePillars: string;
			spotQarinahPrompt: string;
			spotQarinahHint: string;
			metaphorTypePrompt: string;
			domainPrompt: string;
			mapSubjectPrompt: string;
			mapImagePrompt: string;
			mapGroundPrompt: string;
			mapTypePrompt: string;
			stepQarinahCrumb: string;
			stepTypeCrumb: string;
			stepDomainCrumb: string;
			stepSubjectCrumb: string;
			stepImageCrumb: string;
			stepGroundCrumb: string;
			reviewTitle: string;
			submitButton: string;
		};
	};
	settings: {
		title: string;
		buttonAria: string;
		languageSection: string;
		themeSection: string;
		themeLight: string;
		themeDark: string;
		readerSection: string;
		readerSectionHint: string;
		readerLayers: {
			meaning: string;
			irab: string;
			nahw: string;
			mutashabih: string;
			asbab: string;
			qiraat: string;
			wujuh: string;
			khatib: string;
			balagha: string;
		};
		quizSection: string;
		usulQuizLabel: string;
		usulQuizHint: string;
		balaghaQuizLabel: string;
		balaghaQuizHint: string;
		sourcesLink: string;
		sourcesDescription: string;
		installApp: string;
		closeAria: string;
	};
	verse: {
		meccan: string;
		madinan: string;
		verseMeaningTitle: string;
		translationBadge: string;
		tafsirBadge: string;
		mukhtasarEnTitle: string;
		mukhtasarEnSub: string;
		mukhtasarIdTitle: string;
		mukhtasarIdSub: string;
		mukhtasarArTitle: string;
		mukhtasarArSub: string;
		irabTitle: string;
		clauseCount: (index: number, total: number) => string;
		clausesAria: string;
		noTreeTitle: string;
		classicalIrabShort: string;
		surahGoalLabel: string;
		surahDetails: string;
		revelationOrder: (seq: number) => string;
		asbabBadge: (count: number) => string;
		asbabDrawerTitle: string;
		asbabSectionTitle: string;
		usulBadge: (count: number) => string;
		usulSectionTitle: string;
		balaghaBadge: (count: number) => string;
		balaghaSectionTitle: string;
		nahwTabTitle: string;
		treebankNoorBayan: string;
		irabViewsAria: string;
		irabDiagram: string;
		irabClassical: string;
		mutashabihBadge: (count: number) => string;
		mutashabihSectionTitle: string;
		mutashabihCounterpartAyah: string;
		mutashabihCurrentAyah: string;
		mutashabihMatchScore: (percent: number) => string;
		mutashabihDabtTitle: string;
		mutashabihTawjihTitle: string;
		mutashabihJumpToAyah: string;
		mutashabihCategoryIdentical: string;
		mutashabihCategoryOpening: string;
		mutashabihCategoryEnding: string;
		mutashabihCategoryPhrase: string;
		mutashabihCategorySwap: string;
		mutashabihLegendExact: string;
		mutashabihLegendHaraka: string;
		mutashabihLegendDiff: string;
		mutashabihLegendExtra: string;
		mutashabihSurahDistance: (count: number) => string;
		mutashabihEmptyState: string;
		mutashabihReturnToAyah: (coord: string) => string;
		irabModel: string;
		irabModelTitle: string;
		irabModelSource: string;
		irabCitationTitle: string;
		irabCitationBadge: (count: number) => string;
		irabCitationSource: string;
		irabCitationIntro: (verseRef: string) => string;
	};
	sheet: {
		analysisAria: (wordNumber: number) => string;
		closeAria: string;
		expandAria: string;
		collapseAria: string;
		classicalIrab: string;
		sarf: string;
		irabReferenceTitle: string;
		irabReferenceSource: (page: number) => string;
		irabReferenceBab: (bab: string) => string;
		irabReferenceCitations: (count: number) => string;
		wordMeaning: string;
		searchThisRoot: string;
		searchThisWord: string;
		inQuran: string;
		/** Occurrences, distinct verses, distinct surahs. */
		occurrences: (count: number, verses: number, surahs: number) => string;
		wordGlossSource: string;
		dictionaries: string;
		maqayisTitle: string;
		mufradatTitle: string;
		laneTitle: string;
		laneThisWord: string;
		laneOtherEntries: (count: number) => string;
		tabsAria: string;
		tabHere: string;
		tabAcross: string;
		wujuhTitle: string;
		/** Between the headword and what follows it. */
		wujuhSeparator: string;
		wujuhInThisVerse: string;
		wujuhSenseOf: (sense: number, total: number) => string;
		wujuhNotCited: (total: number) => string;
		wujuhThisVerse: string;
		wujuhUnnamedSense: (sense: number) => string;
		wujuhNoVerses: string;
		lanePage: (page: number) => string;
		qiraatTitle: string;
		qiraatIsolation: string;
		qiraatWasl: string;
		qiraatSemanticNote: string;
	};
	surahs: {
		countEyebrow: (count: number) => string;
		pageTitle: string;
	};
	history: {
		title: string;
		clearAll: string;
		removeAria: (label: string) => string;
		/** Tag on a saved verse text search; Examples searches use `common.examplesNav`. */
		kindVerses: string;
		/** The reader's way back to the results page a verse was opened from. */
		backTo: (label: string) => string;
		dismissAria: string;
		settingsSection: string;
		rememberLabel: string;
		rememberHint: string;
	};
	find: {
		pageTitle: string;
		emptyHint: string;
		/** After the verse count when only part of the results is listed. */
		showing: (limit: number) => string;
		surahLabel: string;
	};
	examples: {
		rootPlaceholder: string;
		lemmaPlaceholder: string;
		pageTitle: string;
		lead: string;
		presetHal: string;
		presetAfala: string;
		presetFaala: string;
		presetFail: string;
		presetHalState: string;
		filterRoot: string;
		filterLemma: string;
		filterPos: string;
		posHint: string;
		posGroups: {
			word: string;
			particle: string;
			clitic: string;
		};
		filterForm: string;
		filterRelation: string;
		relationHint: string;
		relationGroups: {
			core: string;
			nom: string;
			clause: string;
		};
		facetPos: string;
		facetForm: string;
		facetLemma: string;
		facetRelation: string;
		anyOption: string;
		noOptionMatch: string;
		clearFilter: (label: string) => string;
		wordsFound: (count: number, limit: number) => string;
		noWordsMatch: string;
		showMore: string;
		chooseCriteriaHint: string;
		moreFilters: string;
		fewerFilters: string;
	};
	sources: {
		pageTitle: string;
		intro: string;
		coverageHeading: string;
		coverageBody: (stats: Manifest["stats"]) => string;
		licenseLabel: string;
		kinds: Record<string, string>;
		items: Record<string, SourceItemTranslation>;
	};
}
