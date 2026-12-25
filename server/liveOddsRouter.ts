import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { entries } from "../drizzle/schema";
import { router } from "./_core/trpc";
import { premiumProcedure } from "./access/premiumAccess";
import { getDb } from "./db";
import { getOddsFetchedAt } from "./scraping/ingestRaceOdds";

export const liveOddsRouter = router({
  /** 保存済みの最新単勝オッズ。取得元へは直接アクセスしない。 */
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
            })
            .from(entries)
            .where(eq(entries.raceId, input.raceId))
            .orderBy(asc(entries.horseNumber))
        : [];
      return { fetchedAt: getOddsFetchedAt(input.raceId), horses: rows };
    }),
});
