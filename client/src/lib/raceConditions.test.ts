import { describe, expect, it } from "vitest";
import { formatHorseWeight, shouldRerunForConditions, trackConditionLabel } from "./raceConditions";

describe("raceConditions", () => {
  it("馬場状態を日本語で表示する", () => {
    expect(trackConditionLabel("heavy")).toBe("重");
    expect(trackConditionLabel("bad")).toBe("不良");
    expect(trackConditionLabel(null)).toBeNull();
  });

  it("馬体重は増減つきで表示し、未発表を推測しない", () => {
    expect(formatHorseWeight(480, 4)).toBe("480kg (+4)");
    expect(formatHorseWeight(480, -6)).toBe("480kg (-6)");
    expect(formatHorseWeight(480, 0)).toBe("480kg (±0)");
    expect(formatHorseWeight(480, null)).toBe("480kg");
    expect(formatHorseWeight(null, null)).toBe("未発表");
  });

  it("予想より後に発表された時だけ再計算する", () => {
    expect(shouldRerunForConditions("2026-12-26T03:00:00Z", "2026-12-26T02:00:00Z")).toBe(true);
    expect(shouldRerunForConditions("2026-12-26T01:00:00Z", "2026-12-26T02:00:00Z")).toBe(false);
    expect(shouldRerunForConditions(null, "2026-12-26T02:00:00Z")).toBe(false);
  });
});
