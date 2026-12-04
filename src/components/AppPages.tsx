import { lazy } from "react";
import { isQuizLens } from "../lib/quizPrefs";
import type { ReaderPrefs } from "../lib/readerPrefs";
import { examplesPath, findPath } from "../lib/route";
import type { ExampleQuery, Manifest, Route } from "../lib/types";
import { VerseScreen } from "./VerseScreen";

const ExampleSearch = lazy(() =>
	import("./ExampleSearch").then((m) => ({
		default: m.ExampleSearch,
	})),
);
const FindResults = lazy(() =>
	import("./FindResults").then((m) => ({ default: m.FindResults })),
);
const SourcesPage = lazy(() =>
	import("./SourcesPage").then((m) => ({ default: m.SourcesPage })),
);
const SurahIndex = lazy(() =>
	import("./SurahIndex").then((m) => ({ default: m.SurahIndex })),
);
const QuizScreen = lazy(() =>
	import("./QuizScreen").then((m) => ({ default: m.QuizScreen })),
);

export function navigateHash(path: string) {
	if (location.hash !== `#${path}`) location.hash = path;
}

function openVersePath(sura: number, verse: number, word?: number) {
	navigateHash(word ? `/${sura}/${verse}/${word}` : `/${sura}/${verse}`);
}

interface Props {
	manifest: Manifest;
	route: Route;
	readerPrefs: ReaderPrefs;
	usulQuizEnabled: boolean;
	balaghaQuizEnabled: boolean;
	openSearch: (next?: Partial<ExampleQuery>) => void;
	/** Swap the current history entry for `path`, e.g. while a search is edited. */
	replacePath: (path: string) => void;
	onOpenSettings: () => void;
}

export function AppPages({
	manifest,
	route,
	readerPrefs,
	usulQuizEnabled,
	balaghaQuizEnabled,
	openSearch,
	replacePath,
	onOpenSettings,
}: Props) {
	switch (route.page) {
		case "verse":
			return (
				<VerseScreen
					manifest={manifest}
					sura={route.sura}
					verseNumber={route.verse}
					wordNumber={route.word}
					tab={route.tab}
					target={route.target}
					readerPrefs={readerPrefs}
					onNavigate={(sura, verse, word, params) => {
						const q = params
							? `?${new URLSearchParams(params).toString()}`
							: "";
						navigateHash(
							word ? `/${sura}/${verse}/${word}${q}` : `/${sura}/${verse}${q}`,
						);
					}}
					onSearch={openSearch}
				/>
			);
		case "search":
			return (
				<ExampleSearch
					query={route.example ?? {}}
					onQuery={(next) => replacePath(examplesPath(next))}
					onOpen={openVersePath}
					onNavigate={navigateHash}
				/>
			);
		case "find":
			return (
				<FindResults
					manifest={manifest}
					find={route.find ?? { q: "" }}
					onFind={(next) => replacePath(findPath(next))}
					onOpen={openVersePath}
					onNavigate={navigateHash}
				/>
			);
		case "surahs":
			return (
				<SurahIndex
					manifest={manifest}
					onOpen={(sura) => navigateHash(`/${sura}/1`)}
				/>
			);
		case "sources":
			return <SourcesPage manifest={manifest} />;
		case "quiz":
			return (
				<QuizScreen
					manifest={manifest}
					initialLens={isQuizLens(route.tab) ? route.tab : undefined}
					usulQuizEnabled={usulQuizEnabled}
					balaghaQuizEnabled={balaghaQuizEnabled}
					onLensChange={(nextLens) => replacePath(`/quiz?lens=${nextLens}`)}
					onOpenInReader={openVersePath}
					onOpenSearch={openSearch}
					onOpenSettings={onOpenSettings}
				/>
			);
		default:
			return null;
	}
}
