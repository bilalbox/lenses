// From pwakit: change it there, then run `pk upgrade`.

/**
 * Builds feedback hand-off links to the hosted feedback page, with a prefilled
 * `mailto:` fallback for offline and single-file builds. Zero browser globals
 * and zero runtime dependencies: everything comes in as arguments.
 */

export const DEFAULT_FEEDBACK_URL = "https://feedback.23p.dev/";
export const DEFAULT_FEEDBACK_EMAIL = "dev@23p.dev";

export type FeedbackKind = "issue" | "suggestion";
export type FeedbackLocale = "en" | "ar" | "id";
export type FeedbackDetailValue = string | number | boolean | null | undefined;

export interface FeedbackContext {
	readonly app: string;
	readonly appName?: string | undefined;
	readonly version: string;
	readonly screen: string;
	readonly item?: string | null | undefined;
	readonly lang?: FeedbackLocale | undefined;
	readonly kind?: FeedbackKind | undefined;
	readonly details?: Readonly<Record<string, FeedbackDetailValue>> | undefined;
}

export interface FeedbackMailtoWords {
	readonly keep: string;
	readonly write: string;
	readonly subject?: string | undefined;
}

export interface FeedbackUrlOptions {
	readonly baseUrl?: string | undefined;
}

export interface FeedbackMailtoOptions {
	readonly email?: string | undefined;
	readonly words: FeedbackMailtoWords;
}

export interface FeedbackHrefOptions
	extends FeedbackUrlOptions,
		FeedbackMailtoOptions {
	readonly online?: boolean | undefined;
	readonly standalone?: boolean | undefined;
}

const MAX_VERSION = 80;
const MAX_SCREEN = 120;
const MAX_ITEM = 120;
const MAX_DETAILS_URL = 900;
const MAX_DETAIL_VALUE = 250;

/** Slices a string by Unicode code points so no surrogate pair is split. */
export function truncateCodePoints(value: string, max: number): string {
	if (max <= 0) return "";
	return [...value].slice(0, max).join("");
}

/** Formats defined, non-empty detail entries as `Key: value` lines. */
export function formatFeedbackDetails(
	details?: Readonly<Record<string, FeedbackDetailValue>>,
): string[] {
	if (!details) return [];
	const lines: string[] = [];
	for (const [key, raw] of Object.entries(details)) {
		if (raw === null || raw === undefined) continue;
		const text =
			typeof raw === "boolean" ? (raw ? "yes" : "no") : String(raw).trim();
		if (!text) continue;
		lines.push(`${key}: ${truncateCodePoints(text, MAX_DETAIL_VALUE)}`);
	}
	return lines;
}

function appendParam(params: string[], key: string, value: string): void {
	params.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
}

/** Builds a link to the hosted feedback page with context prefilled in query parameters. */
export function feedbackUrl(
	context: FeedbackContext,
	options: FeedbackUrlOptions = {},
): string {
	const base =
		(options.baseUrl ?? DEFAULT_FEEDBACK_URL).split("#")[0] ??
		DEFAULT_FEEDBACK_URL;
	const params: string[] = [];
	appendParam(params, "app", context.app);
	appendParam(params, "v", truncateCodePoints(context.version, MAX_VERSION));
	appendParam(params, "screen", truncateCodePoints(context.screen, MAX_SCREEN));
	if (context.item) {
		appendParam(params, "item", truncateCodePoints(context.item, MAX_ITEM));
	}
	if (context.lang) {
		appendParam(params, "lang", context.lang);
	}
	if (context.kind) {
		appendParam(params, "kind", context.kind);
	}
	const details = formatFeedbackDetails(context.details).join("\n");
	if (details) {
		appendParam(
			params,
			"details",
			truncateCodePoints(details, MAX_DETAILS_URL),
		);
	}
	const joiner = base.includes("?") ? "&" : "?";
	return `${base}${joiner}${params.join("&")}`;
}

function buildMailto(
	email: string,
	subject: string,
	lines: readonly string[],
): string {
	// Not URLSearchParams, which encodes spaces as `+`.
	return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
}

/**
 * Builds a `mailto:` link with the developer details prefilled in English and
 * bounded per field so common email apps accept it.
 */
export function feedbackMailto(
	context: FeedbackContext,
	options: FeedbackMailtoOptions,
): string {
	const email = options.email ?? DEFAULT_FEEDBACK_EMAIL;
	const screen = truncateCodePoints(context.screen, MAX_SCREEN);
	const item = context.item ? truncateCodePoints(context.item, MAX_ITEM) : null;
	const version = truncateCodePoints(context.version, MAX_VERSION);
	const subject =
		options.words.subject ??
		`${context.appName ?? context.app}: feedback (${item ?? screen})`;

	const lines: string[] = [
		options.words.keep,
		`App: ${version}`,
		`Screen: ${screen}`,
		...(item === null ? [] : [`Item: ${item}`]),
		...formatFeedbackDetails(context.details),
		"",
		options.words.write,
	];
	return buildMailto(email, subject, lines);
}

/**
 * Returns the hosted feedback URL when online in a normal web build, or the
 * prefilled `mailto:` fallback when offline or running as a standalone file.
 */
export function feedbackHref(
	context: FeedbackContext,
	options: FeedbackHrefOptions,
): { href: string; external: boolean } {
	if (options.online !== false && !options.standalone) {
		return {
			href: feedbackUrl(context, { baseUrl: options.baseUrl }),
			external: true,
		};
	}
	return {
		href: feedbackMailto(context, {
			email: options.email,
			words: options.words,
		}),
		external: false,
	};
}
