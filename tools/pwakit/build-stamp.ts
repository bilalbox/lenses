// From pwakit: change it there, then run `pk upgrade`.
import { execFileSync } from "node:child_process";

/**
 * Which build this is, for the About page and for reports: `2026-12-31 (e6e6d34)`, with a `+`
 * after the commit if there were changes that were not committed.
 *
 * The date is the commit's. With the time of the build, deploying the same commit again would
 * look like an update to everyone. Pass it to Vite's `define`.
 */
export function buildStamp(cwd: string = process.cwd()): string {
	const git = (...args: string[]) =>
		execFileSync("git", args, {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	try {
		const commit = git("log", "-1", "--format=%cs (%h");
		return `${commit}${git("status", "--porcelain") ? "+" : ""})`;
	} catch {
		return "unknown"; // Not in a clone, or without a commit.
	}
}
