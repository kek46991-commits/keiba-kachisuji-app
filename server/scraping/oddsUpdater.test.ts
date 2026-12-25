import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ingestRaceOdds = vi.hoisted(() => vi.fn());
vi.mock("./ingestRaceOdds", () => ({ ingestRaceOdds }));

const result = (extra = {}) => ({ dates: [], racesByDate: {}, racesTargeted: 1, racesUpdated: 1, racesWithoutOdds: 0, entriesUpdated: 1, errors: [], blocked: null, ...extra });

describe("runOddsUpdate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    ingestRaceOdds.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("実行中は重ねて取得しない", async () => {
    const { runOddsUpdate } = await import("./oddsUpdater");
    let finish!: (value: unknown) => void;
    ingestRaceOdds.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const first = runOddsUpdate();
    expect(await runOddsUpdate()).toBeNull();
    finish(result());
    expect(await first).not.toBeNull();
    expect(ingestRaceOdds).toHaveBeenCalledTimes(1);
  });

  it("アクセス制限を受けたら休止し、休止後に再開する", async () => {
    const { runOddsUpdate, getOddsUpdateStatus } = await import("./oddsUpdater");
    ingestRaceOdds.mockResolvedValue(result({ blocked: { status: 429, retryAfterMs: null } }));
    await runOddsUpdate();
    expect(getOddsUpdateStatus().pausedUntil).not.toBeNull();
    expect(await runOddsUpdate()).toBeNull();
    vi.advanceTimersByTime(6 * 60 * 1000);
    ingestRaceOdds.mockResolvedValue(result());
    expect(await runOddsUpdate()).not.toBeNull();
    expect(getOddsUpdateStatus().pausedUntil).toBeNull();
  });

  it("休止時間は上限60分で、Retry-After が長ければ従う", async () => {
    const { getOddsBackoffMs } = await import("./oddsUpdater");
    expect(getOddsBackoffMs(1, null)).toBe(6 * 60_000);
    expect(getOddsBackoffMs(10, null)).toBe(60 * 60_000);
    expect(getOddsBackoffMs(1, 90 * 60_000)).toBe(90 * 60_000);
  });
});
