import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shouldFetchEntryPage } from "./ingestRaceCards";
import { fetchHtml, resetRequestGate } from "./netkeibaHttp";

describe("出馬表の取得間隔", () => {
  const race = { raceDate: "2026-12-26", postTime: "15:00" };
  const at = (time: string, date = "2026-12-26") => new Date(`${date}T${time}:00+09:00`);

  it("未取得なら取得し、発走直前は15分、当日はそれ以外3時間空ける", () => {
    expect(shouldFetchEntryPage(race, undefined, at("09:00"))).toBe(true);
    expect(shouldFetchEntryPage(race, at("09:00").getTime(), at("10:00"))).toBe(false);
    expect(shouldFetchEntryPage(race, at("09:00").getTime(), at("12:00"))).toBe(true);
    expect(shouldFetchEntryPage(race, at("14:00").getTime(), at("14:14"))).toBe(false);
    expect(shouldFetchEntryPage(race, at("14:00").getTime(), at("14:15"))).toBe(true);
  });

  it("発走後は取り直さない", () => {
    expect(shouldFetchEntryPage(race, at("09:00").getTime(), at("15:01"))).toBe(false);
  });
});

describe("リクエストの間隔と休止", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRequestGate();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetRequestGate();
  });

  it("同時に呼ばれても1秒ずつ空けて送る", async () => {
    const fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const all = Promise.all([fetchHtml("https://example.test/1"), fetchHtml("https://example.test/2")]);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await all;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("制限されたら Retry-After の間はアクセスしない", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 429, headers: { "retry-after": "1200" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchHtml("https://example.test/1")).rejects.toMatchObject({ status: 429 });
    await vi.advanceTimersByTimeAsync(19 * 60_000);
    await expect(fetchHtml("https://example.test/2")).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(new Response("ok"));
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(fetchHtml("https://example.test/3")).resolves.toBe("ok");
  });
});
