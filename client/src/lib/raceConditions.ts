import { useEffect, useRef } from "react";

export { trackConditionLabel } from "@shared/trackCondition";

export function formatHorseWeight(weight: number | null | undefined, diff: number | null | undefined): string {
  if (!weight) return "未発表";
  if (diff === null || diff === undefined) return `${weight}kg`;
  return `${weight}kg (${diff > 0 ? "+" : diff === 0 ? "±" : ""}${diff})`;
}

export function shouldRerunForConditions(changedAt: string | null | undefined, predictedAt: Date | string | number | null | undefined): boolean {
  if (!changedAt || !predictedAt) return false;
  return new Date(changedAt).getTime() > new Date(predictedAt).getTime();
}

/** 予想後に馬体重・馬場状態が発表・変更されたら、1回だけ予想を作り直す。 */
export function useRerunOnConditionChange(changedAt: string | null | undefined, predictedAt: Date | string | number | null | undefined, isPending: boolean, rerun: () => void) {
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (isPending || !changedAt || handled.current === changedAt || !shouldRerunForConditions(changedAt, predictedAt)) return;
    handled.current = changedAt;
    rerun();
  }, [changedAt, predictedAt, isPending, rerun]);
}
