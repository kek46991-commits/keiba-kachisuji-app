export type LiveOddsHorse = { horseNumber: number; odds: number | null };

/** 予想結果のオッズを最新の実オッズへ差し替え、EVも計算し直す。取消などで消えた実オッズは残さない。 */
export function applyLiveOdds<T extends { horseNumber: number; winProbability?: number | null; odds: number | null; expectedValue?: number | null; oddsSource?: "official" | "predicted" }>(
  rows: T[],
  horses: LiveOddsHorse[] | undefined,
): T[] {
  if (!horses?.length) return rows;
  const byNumber = new Map(horses.map(horse => [horse.horseNumber, horse.odds]));
  return rows.map(row => {
    const odds = byNumber.get(row.horseNumber);
    if (!odds || odds <= 0) {
      const isStaleOfficial = odds !== undefined && row.oddsSource === "official";
      return isStaleOfficial ? { ...row, odds: null, expectedValue: null } : row;
    }
    const expectedValue = typeof row.winProbability === "number"
      ? Math.round(((row.winProbability / 100) * odds - 1) * 1000) / 10
      : null;
    return { ...row, odds, expectedValue, oddsSource: "official" as const };
  });
}
