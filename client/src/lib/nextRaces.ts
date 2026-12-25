type RaceTime = { raceDate: string; postTime: string | null };

export function getPostDate(race: RaceTime): Date | null {
  if (!race.postTime) return null;
  const date = new Date(`${race.raceDate}T${race.postTime.padStart(5, "0")}:00+09:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getNextRaces<T extends RaceTime>(races: T[], now: Date, limit: number): T[] {
  return races
    .flatMap(race => {
      const at = getPostDate(race);
      return at && at > now ? [{ race, at: at.getTime() }] : [];
    })
    .sort((a, b) => a.at - b.at)
    .slice(0, limit)
    .map(item => item.race);
}

export function formatTimeToPost(race: RaceTime, now: Date): string {
  const at = getPostDate(race);
  if (!at) return "";
  const minutes = Math.ceil((at.getTime() - now.getTime()) / 60_000);
  if (minutes < 60) return `あと${minutes}分`;
  if (minutes < 24 * 60) return `あと${Math.floor(minutes / 60)}時間`;
  const [, month, day] = race.raceDate.split("-").map(Number);
  return `${month}/${day}`;
}

type RaceTarget = { organizer: string | null; raceDate: string; venueName: string; raceNumber: number };

const raceQuery = (race: RaceTarget) => `date=${race.raceDate}&venue=${encodeURIComponent(race.venueName)}&race=${race.raceNumber}`;

/** 中央・地方それぞれの予想画面へのリンク。 */
export function predictionPath(race: RaceTarget): string {
  return `${race.organizer === "NAR" ? "/nar-predictions" : "/predictions"}?${raceQuery(race)}`;
}

export function raceResultPath(race: RaceTarget): string {
  return `/race-result?${raceQuery(race)}`;
}
