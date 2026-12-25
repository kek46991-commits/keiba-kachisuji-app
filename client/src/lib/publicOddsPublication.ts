export type PublicOddsRow = {
  odds: number | null;
  expectedValue: number | null;
};

/**
 * 実オッズが未取得の馬には、能力スコア由来の予想オッズを表示する。
 * 予想オッズは市場で成立した公式オッズではないため、EVと市場シグナルには利用しない。
 */
export const publicOddsPublicationNotice =
  "「予想」と付いたオッズは能力スコアから算出した値です。実オッズではないため、その馬のEVは算出しません。";

export function maskUnlicensedPublicOdds<T extends PublicOddsRow>(rows: T[]): T[] {
  return rows.map(row => ({ ...row, expectedValue: null }));
}
