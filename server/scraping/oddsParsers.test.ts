import { describe, expect, it } from "vitest";
import { isForecastOdds, parseNetkeibaNarOddsApi, parseNetkeibaOddsApi, parseOfficialOddsTime } from "./oddsParsers";

describe("parseNetkeibaOddsApi", () => {
  it("単勝オッズと人気を馬番順に返す", () => {
    const body = JSON.stringify({
      status: "middle",
      data: {
        official_datetime: "2026-09-20 07:55:07",
        odds: {
          "1": { "01": ["24.7", "0", "6"], "02": ["5.4", "0", "2"], "03": ["1.6", "0", "1"] },
          "2": { "01": ["3.3", "13.1", "6"] },
        },
      },
    });

    expect(parseNetkeibaOddsApi(body)).toEqual([
      { horseNumber: 1, odds: 24.7, popularity: 6 },
      { horseNumber: 2, odds: 5.4, popularity: 2 },
      { horseNumber: 3, odds: 1.6, popularity: 1 },
    ]);
  });

  it("オッズ未発売のレスポンスでは空配列を返す", () => {
    expect(parseNetkeibaOddsApi(JSON.stringify({ status: "NG", data: "", reason: "empty free odds schedule" }))).toEqual([]);
    expect(parseNetkeibaOddsApi("<html>error</html>")).toEqual([]);
  });
});

describe("parseOfficialOddsTime", () => {
  it("発表時刻をJSTとして読み、時刻がなければ null にする", () => {
    expect(parseOfficialOddsTime(JSON.stringify({ status: "middle", data: { official_datetime: "2026-12-26 09:56:50" } }))).toBe("2026-12-26T00:56:50.000Z");
    expect(parseOfficialOddsTime(JSON.stringify({ status: "NG", data: "" }))).toBeNull();
    expect(parseOfficialOddsTime("<html>")).toBeNull();
  });
});

describe("isForecastOdds", () => {
  it("発売前の予想オッズだけを検出する", () => {
    expect(isForecastOdds(JSON.stringify({ status: "OK", odds_status: "yoso", ary_odds: { KettoNum: { "2023106645": { Odds: "3.0", Ninki: 1 } } } }))).toBe(true);
    expect(isForecastOdds(JSON.stringify({ status: "yoso", data: {} }))).toBe(true);
    expect(isForecastOdds(JSON.stringify({ status: "OK", odds_status: "real" }))).toBe(false);
    expect(isForecastOdds(JSON.stringify({ status: "middle" }))).toBe(false);
    expect(isForecastOdds("<html>")).toBe(false);
  });
});

describe("parseNetkeibaNarOddsApi", () => {
  it("単勝オッズと人気を馬番順に返し、未発表の馬は除く", () => {
    const body = JSON.stringify({
      status: "OK",
      ary_odds: { "02": { Odds: "3.8", Ninki: 1 }, "01": { Odds: "14.6", Ninki: 8 }, "03": { Odds: "0.0", Ninki: 0 }, "04": { Odds: "---.-", Ninki: "" } },
    });
    expect(parseNetkeibaNarOddsApi(body)).toEqual([
      { horseNumber: 1, odds: 14.6, popularity: 8 },
      { horseNumber: 2, odds: 3.8, popularity: 1 },
    ]);
  });

  it("オッズの無いレスポンスでは空配列を返す", () => {
    expect(parseNetkeibaNarOddsApi(JSON.stringify({ status: "NG" }))).toEqual([]);
    expect(parseNetkeibaNarOddsApi("null")).toEqual([]);
    expect(parseNetkeibaNarOddsApi("<html>error</html>")).toEqual([]);
  });
});
