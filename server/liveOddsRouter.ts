import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { entries, races } from "../drizzle/schema";
import { router } from "./_core/trpc";
import { premiumProcedure } from "./access/premiumAccess";
import { getDb } from "./db";
import { getMinutesToRaceStart } from "./scheduled/fetchNarOdds";
import { getConditionsChangedAt } from "./scraping/ingestRaceCards";
import { getOddsFetchedAt, getOddsOfficialAt } from "./scraping/ingestRaceOdds";

export const liveOddsRouter = router({
  /** 保存済みの最新単勝オッズ・馬体重・馬場状態。取得元へは直接アクセスしない。 */
  getByRace: premiumProcedure
    .input(z.object({ raceId: z.string().min(1).max(32) }))
    .query(async ({ input }) => {
      const db = await getDb();
      const rows = db
        ? await db
            .select({
              horseNumber: entries.horseNumber,
              horseName: entries.horseName,
              odds: entries.odds,
              popularity: entries.popularity,
              horseWeight: entries.horseWeight,
              horseWeightDiff: entries.horseWeightDiff,
            })
            .from(entries)
            .where(eq(entries.raceId, input.raceId))
            .orderBy(asc(entries.horseNumber))
        : [];
      const [race] = db
        ? await db
            .select({ weather: races.weather, trackCondition: races.trackCondition, raceDate: races.raceDate, postTime: races.postTime })
            .from(races)
            .where(eq(races.raceId, input.raceId))
            .limit(1)
        : [];
      const minutesToStart = race ? getMinutesToRaceStart(race.raceDate, race.postTime) : null;
      return {
        weather: race?.weather ?? null,
        trackCondition: race?.trackCondition ?? null,
        // 発走後に予想を作り直さないよう、発走前だけ返す。
        conditionsChangedAt: minutesToStart !== null && minutesToStart > 0 ? getConditionsChangedAt(input.raceId) : null,
        fetchedAt: getOddsFetchedAt(input.raceId),
        officialAt: getOddsOfficialAt(input.raceId),
        horses: rows,
      };
    }),
});
