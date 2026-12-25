import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Clock } from "lucide-react";
import { Link } from "wouter";
import { trackConditionLabel } from "@/lib/raceConditions";
import { formatTimeToPost, getNextRaces } from "@/lib/nextRaces";
import { trpc } from "@/lib/trpc";

const SURFACE_LABELS: Record<string, string> = { turf: "芝", dirt: "ダート", steeplechase: "障害" };

/** ヒーローに、これから発走するレースを発走時刻順で表示する。 */
export function NextRaceBoard() {
  const { data, isLoading, isError } = trpc.raceData.getThisWeekend.useQuery(undefined, { staleTime: 60_000, refetchInterval: 5 * 60_000 });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const nextRaces = useMemo(() => getNextRaces(data ?? [], now, 4), [data, now]);

  return (
    <section className="next-race-board" aria-label="次に発走するレース">
      <div className="next-race-board__head">
        <h2><Clock className="h-4 w-4" aria-hidden="true" /> 次のレース</h2>
        <Link href="/calendar">日程を見る</Link>
      </div>
      {nextRaces.length === 0 ? (
        <p className="next-race-board__empty">
          {isLoading ? "レースを読み込んでいます。" : isError ? "レースを読み込めませんでした。" : "発走前のレースはまだ取り込まれていません。"}
        </p>
      ) : (
        <ul>
          {nextRaces.map((race, index) => {
            const path = race.organizer === "NAR" ? "/nar-predictions" : "/predictions";
            const track = trackConditionLabel(race.trackCondition);
            const course = [race.surface ? SURFACE_LABELS[race.surface] : null, race.distance ? `${race.distance}m` : null].filter(Boolean).join("");
            return (
              <li key={race.raceId}>
                <Link
                  href={`${path}?date=${race.raceDate}&venue=${encodeURIComponent(race.venueName)}&race=${race.raceNumber}`}
                  className={`next-race ${index === 0 ? "next-race--first" : ""}`}
                >
                  <span className="next-race__time">
                    <strong>{race.postTime}</strong>
                    <small>{formatTimeToPost(race, now)}</small>
                  </span>
                  <span className="next-race__body">
                    <strong>{race.venueName}{race.raceNumber}R {race.raceName !== `${race.raceNumber}R` ? race.raceName : ""}</strong>
                    <small>{[course, race.headCount ? `${race.headCount}頭` : null, track ? `馬場 ${track}` : null].filter(Boolean).join(" ・ ")}</small>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
