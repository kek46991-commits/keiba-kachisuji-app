const TRACK_CONDITION_LABELS: Record<string, string> = { good: "良", slightly_heavy: "稍重", heavy: "重", bad: "不良" };

/** 未発表は null を返す。「良」とは推測しない。 */
export function trackConditionLabel(value: string | null | undefined): string | null {
  return value ? TRACK_CONDITION_LABELS[value] ?? value : null;
}
