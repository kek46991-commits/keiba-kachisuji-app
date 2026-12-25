import { describe, expect, it } from "vitest";
import { formatTimeToPost, getNextRaces, predictionPath } from "./nextRaces";

const now = new Date("2026-12-26T10:00:00+09:00");
const race = (raceDate: string, postTime: string | null) => ({ raceDate, postTime });

describe("nextRaces", () => {
  it("発走済み・時刻未定を除き、発走時刻順に返す", () => {
    const list = [race("2026-12-27", "09:50"), race("2026-12-26", "10:30"), race("2026-12-26", "9:55"), race("2026-12-26", null), race("2026-12-26", "10:05")];
    expect(getNextRaces(list, now, 2)).toEqual([race("2026-12-26", "10:05"), race("2026-12-26", "10:30")]);
  });

  it("発走までの時間を表示する", () => {
    expect(formatTimeToPost(race("2026-12-26", "10:05"), now)).toBe("あと5分");
    expect(formatTimeToPost(race("2026-12-26", "13:30"), now)).toBe("あと3時間");
    expect(formatTimeToPost(race("2026-12-28", "13:30"), now)).toBe("12/28");
  });

  it("中央と地方で正しい予想画面へつなぐ", () => {
    const target = { raceDate: "2026-12-26", venueName: "阪神", raceNumber: 9 };
    expect(predictionPath({ ...target, organizer: "JRA" })).toBe("/predictions?date=2026-12-26&venue=%E9%98%AA%E7%A5%9E&race=9");
    expect(predictionPath({ ...target, organizer: "NAR" })).toContain("/nar-predictions?");
  });
});
