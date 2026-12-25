import { describe, expect, it } from "vitest";
import { applyLiveOdds } from "./liveOdds";

describe("applyLiveOdds", () => {
  const rows = [
    { horseNumber: 1, winProbability: 25, odds: 3, expectedValue: null, oddsSource: "predicted" as const },
    { horseNumber: 2, winProbability: 10, odds: 9, expectedValue: null, oddsSource: "predicted" as const },
  ];

  it("実オッズがある馬だけ差し替えてEVを計算する", () => {
    expect(applyLiveOdds(rows, [{ horseNumber: 1, odds: 5 }, { horseNumber: 2, odds: null }])).toEqual([
      { horseNumber: 1, winProbability: 25, odds: 5, expectedValue: 25, oddsSource: "official" },
      rows[1],
    ]);
  });

  it("実オッズが未取得なら元の値を保つ", () => {
    expect(applyLiveOdds(rows, undefined)).toBe(rows);
  });
});
