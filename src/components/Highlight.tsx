import type { ReactNode } from "react";

/** `text` with each case-insensitive occurrence of `needle` wrapped in `<mark>`. */
export function highlight(text: string, needle: string) {
	if (needle.length < 2) return text;
	const parts: (string | ReactNode)[] = [];
	let cursor = 0;
	const lower = text.toLowerCase();
	const target = needle.toLowerCase();
	while (cursor < text.length) {
		const at = lower.indexOf(target, cursor);
		if (at < 0) {
			parts.push(text.slice(cursor));
			break;
		}
		if (at > cursor) parts.push(text.slice(cursor, at));
		parts.push(<mark key={at}>{text.slice(at, at + target.length)}</mark>);
		cursor = at + target.length;
	}
	return parts;
}
