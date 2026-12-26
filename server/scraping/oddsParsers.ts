/**
 * 単勝オッズ・人気のパーサー。
 * 中央・地方とも netkeiba のオッズAPI（JSON）を解析する。
 * いずれも未発表（0.0や空欄）のときは値を返さず、架空のオッズを作らない。
 */

export type ParsedOdds = {
  horseNumber: number;
  odds: number;
  popularity: number | null;
};

/**
 * netkeibaオッズAPIのレスポンスから単勝オッズを取り出す。
 * data.odds["1"] が単勝で、キーが馬番（ゼロ埋め）、値が [オッズ, 複勝下限, 人気] の配列。
 */
export function parseNetkeibaOddsApi(body: string): ParsedOdds[] {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return [];
  }
  if (typeof payload !== "object" || payload === null) return [];
  const data = (payload as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return [];
  const oddsRoot = (data as { odds?: unknown }).odds;
  if (typeof oddsRoot !== "object" || oddsRoot === null) return [];
  const win = (oddsRoot as Record<string, unknown>)["1"];
  if (typeof win !== "object" || win === null) return [];

  const parsed: ParsedOdds[] = [];
  for (const [key, value] of Object.entries(win as Record<string, unknown>)) {
    const horseNumber = Number(key);
    if (!Number.isInteger(horseNumber) || horseNumber <= 0) continue;
    if (!Array.isArray(value)) continue;
    const odds = Number(value[0]);
    const popularity = Number(value[2]);
    if (!Number.isFinite(odds) || odds <= 0) continue;
    parsed.push({
      horseNumber,
      odds,
      popularity: Number.isInteger(popularity) && popularity > 0 ? popularity : null,
    });
  }
  return parsed.sort((a, b) => a.horseNumber - b.horseNumber);
}

/** 発売前にnetkeibaが返す独自の予想オッズか。実際に発売されたオッズではないため保存しない。 */
export function isForecastOdds(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { status?: unknown; odds_status?: unknown } | null;
    return payload?.status === "yoso" || payload?.odds_status === "yoso";
  } catch {
    return false;
  }
}

/** 中央のオッズAPIが返す、オッズの発表時刻（JST）。取得時刻より大きく遅れることがある。 */
export function parseOfficialOddsTime(body: string): string | null {
  try {
    const payload = JSON.parse(body) as { data?: { official_datetime?: unknown } | null } | null;
    const match = String(payload?.data?.official_datetime ?? "").match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
    return match ? new Date(`${match[1]}T${match[2]}+09:00`).toISOString() : null;
  } catch {
    return null;
  }
}

/** 地方のオッズAPI。ary_odds のキーが馬番（ゼロ埋め）、値が { Odds, Ninki }。 */
export function parseNetkeibaNarOddsApi(body: string): ParsedOdds[] {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return [];
  }
  const win = (payload as { ary_odds?: unknown } | null)?.ary_odds;
  if (typeof win !== "object" || win === null) return [];

  const parsed: ParsedOdds[] = [];
  for (const [key, value] of Object.entries(win as Record<string, { Odds?: unknown; Ninki?: unknown } | null>)) {
    const horseNumber = Number(key);
    const odds = Number(value?.Odds);
    const popularity = Number(value?.Ninki);
    if (!Number.isInteger(horseNumber) || horseNumber <= 0) continue;
    if (!Number.isFinite(odds) || odds <= 0) continue;
    parsed.push({ horseNumber, odds, popularity: Number.isInteger(popularity) && popularity > 0 ? popularity : null });
  }
  return parsed.sort((a, b) => a.horseNumber - b.horseNumber);
}
