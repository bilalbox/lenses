/**
 * Conditional TypeScript 7.1+ Content Mapper typecheck runner.
 *
 * - Without `contentMappers` in root or referenced `tsconfig*.json`: runs plain `tsc -b`.
 * - With `contentMappers`: verifies `typescript >= 7.1.0` and runs `tsc -b --runExternalCode`.
 * - `--print-extensions`: prints resolved mapped file suffixes (one per line) and exits 0.
 *
 * Uses only Node built-ins so Targets run it directly and the kit can import
 * `discoverContentMappers` for its Wiring probe without duplicating logic.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type DiscoveredContentMapper = {
	package: string;
	tsconfig: string;
	extensions: string[];
};

export type ContentMapperDiscovery = {
	hasContentMappers: boolean;
	mappers: DiscoveredContentMapper[];
	extensions: string[];
};

type RawContentMapper = {
	package?: unknown;
	extensions?: unknown;
};

type RawTsconfig = {
	extends?: unknown;
	references?: unknown;
	contentMappers?: unknown;
};

/** Strip `//` and `/* *\/` comments and trailing commas outside JSON strings. */
function stripJsonc(text: string): string {
	let withoutComments = "";
	let i = 0;
	let inString = false;
	while (i < text.length) {
		const ch = text[i]!;
		const next = text[i + 1];
		if (inString) {
			withoutComments += ch;
			if (ch === "\\" && next !== undefined) {
				withoutComments += next;
				i += 2;
				continue;
			}
			if (ch === '"') inString = false;
			i++;
			continue;
		}
		if (ch === '"') {
			inString = true;
			withoutComments += ch;
			i++;
			continue;
		}
		if (ch === "/" && next === "/") {
			i += 2;
			while (i < text.length && text[i] !== "\n" && text[i] !== "\r") i++;
			continue;
		}
		if (ch === "/" && next === "*") {
			i += 2;
			const close = text.indexOf("*/", i);
			i = close === -1 ? text.length : close + 2;
			continue;
		}
		withoutComments += ch;
		i++;
	}

	// Remove trailing commas only outside string literals.
	let out = "";
	inString = false;
	for (let j = 0; j < withoutComments.length; j++) {
		const ch = withoutComments[j]!;
		const next = withoutComments[j + 1];
		if (inString) {
			out += ch;
			if (ch === "\\" && next !== undefined) {
				out += next;
				j++;
				continue;
			}
			if (ch === '"') inString = false;
			continue;
		}
		if (ch === '"') {
			inString = true;
			out += ch;
			continue;
		}
		if (ch === ",") {
			let k = j + 1;
			while (k < withoutComments.length && /\s/.test(withoutComments[k]!)) {
				k++;
			}
			const after = withoutComments[k];
			if (after === "}" || after === "]") continue;
		}
		out += ch;
	}
	return out;
}

function readJsoncObject(filePath: string): RawTsconfig | null {
	try {
		const parsed: unknown = JSON.parse(
			stripJsonc(readFileSync(filePath, "utf8")),
		);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return null;
		}
		return parsed as RawTsconfig;
	} catch {
		return null;
	}
}

function isFile(path: string): boolean {
	try {
		return statSync(path).isFile();
	} catch {
		return false;
	}
}

function isDir(path: string): boolean {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

function resolveTsconfigPath(baseDir: string, refPath: string): string | null {
	const candidate = resolve(baseDir, refPath);
	if (isFile(candidate)) return candidate;
	if (isDir(candidate)) {
		const inside = join(candidate, "tsconfig.json");
		if (isFile(inside)) return inside;
	}
	const withJson = `${candidate}.json`;
	if (isFile(withJson)) return withJson;
	return null;
}

function normalizeExtension(ext: string): string | null {
	const trimmed = ext.trim().toLowerCase();
	if (!trimmed) return null;
	return trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
}

function normalizeExtensions(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	return raw
		.filter((e): e is string => typeof e === "string")
		.map(normalizeExtension)
		.filter((e): e is string => e !== null);
}

function readMapperDefaultExtensions(
	pkgName: string,
	tsconfigPath: string,
	targetDir: string,
): string[] {
	const candidates: string[] = [];
	const rootDir = resolve(targetDir);
	let cur = dirname(tsconfigPath);
	while (true) {
		candidates.push(join(cur, "node_modules", pkgName, "package.json"));
		if (cur === rootDir) break;
		const parent = dirname(cur);
		if (parent === cur) break;
		cur = parent;
	}
	try {
		const req = createRequire(tsconfigPath);
		candidates.push(req.resolve(`${pkgName}/package.json`));
	} catch {
		// package may not expose ./package.json or may not be installed yet
	}

	for (const pkgJsonPath of candidates) {
		if (!isFile(pkgJsonPath)) continue;
		try {
			const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as {
				typescript?: {
					contentMapper?: {
						extensions?: unknown;
					};
				};
			};
			return normalizeExtensions(pkg.typescript?.contentMapper?.extensions);
		} catch {
			return [];
		}
	}
	return [];
}

/** Resolve effective top-level `contentMappers` following local `extends` shallow replacement. */
function resolveEffectiveMappers(
	tsconfigPath: string,
	seen: Set<string> = new Set(),
): RawContentMapper[] | null {
	if (seen.has(tsconfigPath)) return null;
	seen.add(tsconfigPath);
	const data = readJsoncObject(tsconfigPath);
	if (!data) return null;

	if (Array.isArray(data.contentMappers)) {
		return data.contentMappers.filter(
			(item): item is RawContentMapper =>
				item !== null && typeof item === "object" && !Array.isArray(item),
		);
	}

	const ext = data.extends;
	const extList =
		typeof ext === "string"
			? [ext]
			: Array.isArray(ext)
				? ext.filter((item): item is string => typeof item === "string")
				: [];

	// Last entry in `extends` array wins in TypeScript shallow replacement.
	for (let i = extList.length - 1; i >= 0; i--) {
		const entry = extList[i]!;
		if (!entry.startsWith(".") && !entry.startsWith("/")) continue;
		const parentPath = resolveTsconfigPath(dirname(tsconfigPath), entry);
		if (!parentPath) continue;
		const inherited = resolveEffectiveMappers(parentPath, seen);
		if (inherited !== null) return inherited;
	}
	return null;
}

export function discoverContentMappers(
	targetDir: string,
): ContentMapperDiscovery {
	const root = resolve(targetDir);
	const entryTsconfig = join(root, "tsconfig.json");
	if (!existsSync(entryTsconfig)) {
		return { hasContentMappers: false, mappers: [], extensions: [] };
	}

	const visited = new Set<string>();
	const mappers: DiscoveredContentMapper[] = [];
	const extensionSet = new Set<string>();

	const visit = (tsconfigPath: string): void => {
		const normalized = resolve(tsconfigPath);
		if (visited.has(normalized)) return;
		visited.add(normalized);

		const data = readJsoncObject(normalized);
		if (!data) return;

		const relTsconfig = relative(root, normalized).split("\\").join("/");
		const effective = resolveEffectiveMappers(normalized);
		if (effective && effective.length > 0) {
			for (const entry of effective) {
				if (typeof entry.package !== "string" || !entry.package.trim()) {
					continue;
				}
				const pkg = entry.package.trim();
				const exts = Array.isArray(entry.extensions)
					? normalizeExtensions(entry.extensions)
					: readMapperDefaultExtensions(pkg, normalized, root);
				for (const e of exts) extensionSet.add(e);
				mappers.push({
					package: pkg,
					tsconfig: relTsconfig,
					extensions: [...new Set(exts)].sort(),
				});
			}
		}

		if (Array.isArray(data.references)) {
			for (const ref of data.references) {
				if (
					ref &&
					typeof ref === "object" &&
					typeof (ref as { path?: unknown }).path === "string"
				) {
					const refPath = resolveTsconfigPath(
						dirname(normalized),
						(ref as { path: string }).path,
					);
					if (refPath) visit(refPath);
				}
			}
		}
	};

	visit(entryTsconfig);

	return {
		hasContentMappers: mappers.length > 0,
		mappers,
		extensions: [...extensionSet].sort(),
	};
}

function parseSemverFloor(raw: string): [number, number, number] | null {
	const match = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(raw);
	if (!match) return null;
	return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
}

export function isTs71OrNewer(version: string): boolean {
	const parsed = parseSemverFloor(version);
	if (!parsed) return false;
	const [major, minor] = parsed;
	return major > 7 || (major === 7 && minor >= 1);
}

function childEnvWithLocalBin(cwd: string): NodeJS.ProcessEnv {
	const localBin = join(cwd, "node_modules", ".bin");
	const existing = process.env.PATH ?? "";
	const nextPath = existing ? `${localBin}${delimiter}${existing}` : localBin;
	return { ...process.env, PATH: nextPath };
}

function detectInstalledTsVersion(
	cwd: string,
	env: NodeJS.ProcessEnv,
): string | null {
	const pkgPath = join(cwd, "node_modules", "typescript", "package.json");
	if (isFile(pkgPath)) {
		try {
			const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
				version?: unknown;
			};
			if (typeof pkg.version === "string" && pkg.version.trim()) {
				return pkg.version.trim();
			}
		} catch {
			// fall through to tsc --version
		}
	}
	const res = spawnSync("tsc", ["--version"], {
		cwd,
		encoding: "utf8",
		env,
	});
	if (res.status === 0 && res.stdout) {
		const match = /Version\s+(\S+)/i.exec(res.stdout);
		if (match) return match[1]!;
	}
	return null;
}

function main(): void {
	const cwd = process.cwd();
	const rawArgs = process.argv.slice(2);
	const args = rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs;

	const discovery = discoverContentMappers(cwd);

	if (args.includes("--print-extensions")) {
		for (const ext of discovery.extensions) {
			console.log(ext);
		}
		process.exit(0);
	}

	const env = childEnvWithLocalBin(cwd);

	if (!discovery.hasContentMappers) {
		const res = spawnSync("tsc", ["-b", ...args], {
			cwd,
			stdio: "inherit",
			env,
		});
		if (res.error) throw res.error;
		process.exit(res.status ?? 1);
	}

	const tsVersion = detectInstalledTsVersion(cwd, env);
	if (!tsVersion || !isTs71OrNewer(tsVersion)) {
		const found = tsVersion ?? "unknown";
		console.error(
			`Content Mappers require TypeScript >= 7.1.0, but found ${found}.`,
		);
		console.error(
			'fix: upgrade TypeScript to "typescript": "^7.1.0" and reinstall dependencies',
		);
		process.exit(1);
	}

	const tscArgs = args.includes("--runExternalCode")
		? ["-b", ...args]
		: ["-b", "--runExternalCode", ...args];
	const res = spawnSync("tsc", tscArgs, {
		cwd,
		stdio: "inherit",
		env,
	});
	if (res.error) throw res.error;
	process.exit(res.status ?? 1);
}

const entryArg = process.argv[1];
if (entryArg && import.meta.url === pathToFileURL(entryArg).href) {
	main();
}
