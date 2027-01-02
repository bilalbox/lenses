// From pwakit: change it there, then run `pk upgrade`.

/**
 * Shared types and pure helpers for language-agnostic source/credit metadata
 * paired with localized copy. Zero runtime dependencies.
 */

export interface SourceLink {
	readonly url: string;
	readonly label?: string | undefined;
}

export interface SourceRef<Kind extends string = string> {
	readonly id: string;
	readonly kind?: Kind | undefined;
	readonly url?: string | undefined;
	readonly urls?: readonly SourceLink[] | undefined;
}

export interface SourceCopy {
	readonly title: string;
	readonly attribution?: string | undefined;
	readonly description?: string | undefined;
	readonly license?: string | undefined;
}

export interface ResolvedSource<Kind extends string = string> {
	readonly id: string;
	readonly kind?: Kind | undefined;
	readonly title: string;
	readonly attribution?: string | undefined;
	readonly description?: string | undefined;
	readonly license?: string | undefined;
	readonly links: readonly { readonly url: string; readonly label: string }[];
}

/** Strips scheme and trailing slash for compact link display. */
export function displayUrl(url: string): string {
	return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function linksOf(
	ref: SourceRef,
): { readonly url: string; readonly label: string }[] {
	const raw: SourceLink[] = [];
	if (ref.url) raw.push({ url: ref.url });
	if (ref.urls) raw.push(...ref.urls);
	return raw.map((link) => ({
		url: link.url,
		label: link.label?.trim() || displayUrl(link.url),
	}));
}

/**
 * Merges language-agnostic source refs with localized copy, falling back to
 * `fallback` and then `ref.id` for `title`.
 */
export function resolveSources<Kind extends string = string>(
	refs: readonly SourceRef<Kind>[],
	localize: (id: string) => Partial<SourceCopy> | undefined,
	fallback?: (id: string) => Partial<SourceCopy> | undefined,
): ResolvedSource<Kind>[] {
	return refs.map((ref) => {
		const local = localize(ref.id);
		const fb = fallback?.(ref.id);
		const title = local?.title?.trim() || fb?.title?.trim() || ref.id;
		const attribution = local?.attribution ?? fb?.attribution;
		const description = local?.description ?? fb?.description;
		const license = local?.license ?? fb?.license;
		return {
			id: ref.id,
			...(ref.kind === undefined ? {} : { kind: ref.kind }),
			title,
			...(attribution === undefined ? {} : { attribution }),
			...(description === undefined ? {} : { description }),
			...(license === undefined ? {} : { license }),
			links: linksOf(ref),
		};
	});
}

/**
 * Returns human-readable problems for duplicate IDs, non-`https://` URLs, or
 * missing/empty localized `title` entries across every locale.
 */
export function validateSources(
	refs: readonly SourceRef[],
	locales: Readonly<
		Record<string, Readonly<Record<string, Partial<SourceCopy>>>>
	>,
): string[] {
	const errors: string[] = [];
	const seen = new Set<string>();
	for (const ref of refs) {
		if (seen.has(ref.id)) {
			errors.push(`duplicate source id: ${ref.id}`);
		}
		seen.add(ref.id);
		const urls = [
			...(ref.url ? [ref.url] : []),
			...(ref.urls?.map((l) => l.url) ?? []),
		];
		for (const url of urls) {
			if (!url.startsWith("https://")) {
				errors.push(`source ${ref.id} has non-https url: ${url}`);
			}
		}
		for (const [locale, items] of Object.entries(locales)) {
			const title = items[ref.id]?.title?.trim();
			if (!title) {
				errors.push(`source ${ref.id} missing title for locale ${locale}`);
			}
		}
	}
	return errors;
}
