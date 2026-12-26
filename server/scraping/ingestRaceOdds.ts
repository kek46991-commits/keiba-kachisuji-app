/**
 * 当日の単勝オッズ取込。
 * 中央・地方とも netkeiba のオッズAPIから取得し、
 * entries.odds / entries.popularity を最新値で更新する。未発表の場合は更新せず、推定値を作らない。
 */
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../db";
import { entries, races } from "../../drizzle/schema";
import { describeScrapeError, fetchHtml, isBlockStatus, ScrapeError } from "./netkeibaHttp";
import { jstDate } from "./ingestRaceCards";
import { getMinutesToRaceStart } from "../scheduled/fetchNarOdds";
import { isForecastOdds, parseNetkeibaNarOddsApi, parseNetkeibaOddsApi, parseOfficialOddsTime, type ParsedOdds } from "./oddsParsers";

export type IngestRaceOddsResult = {
  dates: string[];
  /** 日付ごとの取得対象レース数 */
  racesByDate: Record<string, number>;
  racesTargeted: number;
  racesUpdated: number;
  racesWithoutOdds: number;
  entriesUpdated: number;
  errors: Array<{ scope: string; detail: string }>;
  /** 取得元からアクセス制限を受けて中断した場合に設定する */
  blocked: { status: number; retryAfterMs: number | null } | null;
};

/** 発走時刻の遅れに備え、発走後もしばらくは確定オッズを取りに行く。 */
const AFTER_START_MINUTES = 10;

const fetchedAtByRace = new Map<string, string>();

/** 直近でオッズを取得できた時刻。値が変わらなくても取得ごとに進む。 */
export function getOddsFetchedAt(raceId: string): string | null {
  return fetchedAtByRace.get(raceId) ?? null;
}

const officialAtByRace = new Map<string, string>();

/** 取得元が示すオッズの発表時刻。地方など時刻が付かない場合は null。 */
export function getOddsOfficialAt(raceId: string): string | null {
  return officialAtByRace.get(raceId) ?? null;
}

export function isOddsTarget(race: { raceDate: string; postTime: string | null }, now = new Date()): boolean {
  const minutes = getMinutesToRaceStart(race.raceDate, race.postTime, now);
  return minutes === null || minutes >= -AFTER_START_MINUTES;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function netkeibaOddsUrl(netkeibaRaceId: string): string {
  return `https://race.netkeiba.com/api/api_get_jra_odds.html?type=1&locale=ja&race_id=${netkeibaRaceId}&action=init`;
}

function netkeibaNarOddsUrl(netkeibaRaceId: string): string {
  return `https://nar.netkeiba.com/api/api_get_nar_odds.html?type=1&locale=ja&race_id=${netkeibaRaceId}&action=init`;
}

/** 指定日の未確定レースについて単勝オッズを取り込む。 */
export async function ingestRaceOdds(options: {
  dates?: string[];
  raceIds?: string[];
  requestDelayMs?: number;
} = {}): Promise<IngestRaceOddsResult> {
  const dates = options.dates ?? [jstDate(0)];
  const delay = options.requestDelayMs ?? 500;
  const result: IngestRaceOddsResult = {
    dates,
    racesByDate: {},
    racesTargeted: 0,
    racesUpdated: 0,
    racesWithoutOdds: 0,
    entriesUpdated: 0,
    errors: [],
    blocked: null,
  };

  const db = await getDb();
  if (!db) {
    result.errors.push({ scope: "db", detail: "データベースに接続できません" });
    return result;
  }

  const candidates = options.raceIds
    ? await db.select().from(races).where(inArray(races.raceId, options.raceIds))
    : await db
        .select()
        .from(races)
        .where(and(inArray(races.raceDate, dates), inArray(races.status, ["upcoming", "entries_confirmed"])));

  const targets = candidates.filter((race) => isOddsTarget(race));
  result.racesTargeted = targets.length;
  for (const race of targets) result.racesByDate[race.raceDate] = (result.racesByDate[race.raceDate] ?? 0) + 1;

  for (const race of targets) {
    let parsed: ParsedOdds[] = [];
    let forecast = false;
    let officialAt: string | null = null;
    try {
      const netkeibaRaceId = race.netkeibaRaceId ?? race.raceId;
      if (race.organizer === "JRA") {
        const body = await fetchHtml(netkeibaOddsUrl(netkeibaRaceId), { referer: `https://race.netkeiba.com/race/shutuba.html?race_id=${netkeibaRaceId}` });
        forecast = isForecastOdds(body);
        parsed = forecast ? [] : parseNetkeibaOddsApi(body);
        officialAt = parseOfficialOddsTime(body);
      } else {
        const body = await fetchHtml(netkeibaNarOddsUrl(netkeibaRaceId), { referer: `https://nar.netkeiba.com/race/shutuba.html?race_id=${netkeibaRaceId}` });
        forecast = isForecastOdds(body);
        parsed = forecast ? [] : parseNetkeibaNarOddsApi(body);
      }
    } catch (error) {
      const detail = describeScrapeError(error);
      console.error(`[ingestRaceOdds] ${race.raceId} オッズ取得に失敗: ${detail}`);
      result.errors.push({ scope: `${race.organizer} odds ${race.raceId}`, detail });
      if (error instanceof ScrapeError && error.status !== null && isBlockStatus(error.status)) {
        result.blocked = { status: error.status, retryAfterMs: error.retryAfterMs };
        break;
      }
      await sleep(delay);
      continue;
    }

    if (forecast) {
      // 発売前なので、以前に予想値が保存されていれば消す。
      await db.update(entries).set({ odds: null, popularity: null }).where(eq(entries.raceId, race.raceId));
    }
    if (parsed.length === 0) {
      // 発売前・オッズ未発表。エラーではないため件数のみ記録する。
      result.racesWithoutOdds += 1;
      await sleep(delay);
      continue;
    }

    for (const item of parsed) {
      await db
        .update(entries)
        .set({ odds: item.odds, popularity: item.popularity })
        .where(and(eq(entries.raceId, race.raceId), eq(entries.horseNumber, item.horseNumber)));
    }
    fetchedAtByRace.set(race.raceId, new Date().toISOString());
    if (officialAt) officialAtByRace.set(race.raceId, officialAt);
    else officialAtByRace.delete(race.raceId);
    result.entriesUpdated += parsed.length;
    result.racesUpdated += 1;
    await sleep(delay);
  }

  console.log("[ingestRaceOdds] 完了", JSON.stringify({ ...result, errors: result.errors.length }));
  return result;
}
