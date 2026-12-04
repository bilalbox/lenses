export interface BalaghaPillarSet {
	subject: string;
	image: string;
	tool: string;
	ground: string;
}

export interface BalaghaTypeItem {
	label: string;
	reason: string;
}

export interface BalaghaDomains {
	source: string;
	target: string;
	sensory: string;
}

export interface BalaghaSyntax {
	structure: string;
	effect: string;
}

export interface BalaghaFunction {
	title: string;
	tag: string;
	speechAct: string;
}

export interface BalaghaScholarInsight {
	scholar: string;
	book: string;
	insight: string;
}

export interface BalaghaFigure {
	kind: "simile" | "metaphor";
	segment: string;
	mainType: string;
	effort: string;
	pillars: BalaghaPillarSet;
	spanWords?: number[];
	qarina?: string;
	qarinaWords?: number[];
	types?: BalaghaTypeItem[];
	domains?: BalaghaDomains;
	syntax?: BalaghaSyntax;
	functions?: BalaghaFunction[];
	scholars?: BalaghaScholarInsight[];
}

export interface BalaghaConcept {
	id: number;
	snippet: string;
	figureType: string;
	dominantConcept: string;
	childConcept: string;
	conceptPair: string;
	function: string;
	valence: string;
	audience: string;
}

export interface BalaghaRelation {
	type: string;
	nature: string;
	bridge: string;
	purpose: string;
}

export interface VerseBalagha {
	v: number;
	figures?: BalaghaFigure[];
	concepts?: BalaghaConcept[];
	relations?: BalaghaRelation[];
}

export interface SurahBalaghaFile {
	surah: number;
	verses: VerseBalagha[];
}

export interface SpotQarinahQuizItem {
	id: string;
	mode: "spot_qarinah";
	s: number;
	v: number;
	metWords: number[];
	qarinaWords: number[];
	metSpan: string;
	qarinaSpan: string;
	metType: string;
	origin: string;
	mainType: string;
	effort: string;
	domains?: BalaghaDomains | null;
}

export interface MapPillarsQuizItem {
	id: string;
	mode: "map_pillars";
	kind: "simile" | "metaphor";
	s: number;
	v: number;
	segment: string;
	spanWords: number[];
	mainType: string;
	effort: string;
	pillars: BalaghaPillarSet;
}

export interface BalaghaQuizFile {
	spotQarinah: SpotQarinahQuizItem[];
	mapPillars: MapPillarsQuizItem[];
}
