import { afterEach, expect, it, vi } from "vitest";
import { loadSurahs, poolStatus } from "../../src/components/quiz/useQuizPools";

afterEach(() => {
	vi.unstubAllGlobals();
});
it("retains successful files and retries only rejected surahs", async () => {
	const fetchMock = vi
		.fn()
		.mockRejectedValueOnce(Error("offline"))
		.mockResolvedValueOnce(Response.json({ n: 59 }))
		.mockResolvedValueOnce(Response.json({ n: 1 }));
	vi.stubGlobal("fetch", fetchMock);
	expect(await loadSurahs([1, 59])).toEqual([{ n: 59 }]);
	expect(await loadSurahs([1, 59])).toEqual([{ n: 1 }, { n: 59 }]);
	expect(fetchMock).toHaveBeenCalledTimes(3);
});
it("lets available questions win over partial failures and background work", () => {
	expect(poolStatus(1, true, true)).toBe("ready");
	expect(poolStatus(0, true, false)).toBe("loading");
	expect(poolStatus(0, false, true)).toBe("failed");
	expect(poolStatus(0, false, false)).toBe("empty");
});
