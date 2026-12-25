/**
 * オッズ専用の更新ジョブ。出走表・結果の取込とは別に排他するため、長い取込中でも3分毎に動く。
 * 取得元がアクセス制限（403/429/503）を返したら、間隔を倍々に延ばして取得を控える。
 */
import { ingestRaceOdds, type IngestRaceOddsResult } from "./ingestRaceOdds";
import { jstDate } from "./ingestRaceCards";

export const ODDS_INTERVAL_MS = 3 * 60 * 1000;
/** 前日発売分は変動が緩やかなため、取得頻度を抑える。 */
const TOMORROW_INTERVAL_MS = 30 * 60 * 1000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;

export type OddsUpdateStatus = {
  running: boolean;
  lastFinishedAt: string | null;
  pausedUntil: string | null;
  lastResult: IngestRaceOddsResult | null;
  lastError: string | null;
};

let running = false;
let lastFinishedAt: string | null = null;
let lastResult: IngestRaceOddsResult | null = null;
let lastError: string | null = null;
let pausedUntil = 0;
let consecutiveBlocks = 0;
let lastTomorrowAt = 0;

export function getOddsBackoffMs(consecutive: number, retryAfterMs: number | null): number {
  const exponential = Math.min(ODDS_INTERVAL_MS * 2 ** consecutive, MAX_BACKOFF_MS);
  return Math.max(exponential, retryAfterMs ?? 0);
}

export function getOddsUpdateStatus(): OddsUpdateStatus {
  return {
    running,
    lastFinishedAt,
    pausedUntil: pausedUntil > Date.now() ? new Date(pausedUntil).toISOString() : null,
    lastResult,
    lastError,
  };
}

/** 実行中・制限による待機中は何もせず null を返す。 */
export async function runOddsUpdate(options: { dates?: string[]; raceIds?: string[] } = {}): Promise<IngestRaceOddsResult | null> {
  if (running || Date.now() < pausedUntil) return null;
  running = true;
  try {
    const scheduled = !options.dates && !options.raceIds;
    const includeTomorrow = scheduled && Date.now() - lastTomorrowAt >= TOMORROW_INTERVAL_MS;
    const dates = options.dates ?? (includeTomorrow ? [jstDate(0), jstDate(1)] : [jstDate(0)]);
    const result = await ingestRaceOdds({ dates, raceIds: options.raceIds });
    lastResult = result;
    lastError = null;
    if (result.blocked) {
      consecutiveBlocks += 1;
      const waitMs = getOddsBackoffMs(consecutiveBlocks, result.blocked.retryAfterMs);
      pausedUntil = Date.now() + waitMs;
      console.warn(`[oddsUpdater] 取得元が HTTP ${result.blocked.status} を返したため ${Math.ceil(waitMs / 60000)} 分間オッズ取得を休止します`);
    } else {
      consecutiveBlocks = 0;
      // 起動直後は翌日の出走表が未取込のことがあるため、対象があった時だけ取得済みとみなす。
      if (includeTomorrow && result.racesByDate[jstDate(1)]) lastTomorrowAt = Date.now();
    }
    return result;
  } catch (error) {
    lastError = String(error);
    console.error("[oddsUpdater] オッズ更新中に例外が発生しました:", error);
    return null;
  } finally {
    lastFinishedAt = new Date().toISOString();
    running = false;
  }
}
