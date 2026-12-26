import { formatHorseWeight, trackConditionLabel } from "@/lib/raceConditions";
import { trpc } from "@/lib/trpc";

export function useLiveOdds(raceId: string | null | undefined) {
  return trpc.liveOdds.getByRace.useQuery(
    { raceId: raceId ?? "" },
    { enabled: Boolean(raceId), refetchInterval: 30_000, refetchIntervalInBackground: false },
  );
}

const formatTime = (iso: string | null | undefined) => iso
  ? new Date(iso).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" })
  : null;

export function LiveOddsPanel({ raceId }: { raceId: string | null | undefined }) {
  const { data, isError } = useLiveOdds(raceId);
  if (!raceId) return null;

  const hasOdds = data?.horses.some(horse => horse.odds && horse.odds > 0) ?? false;
  const hasWeights = data?.horses.some(horse => horse.horseWeight) ?? false;
  const horses = hasOdds || hasWeights ? data?.horses ?? [] : [];
  const fetchedAt = formatTime(data?.fetchedAt);
  const officialAt = formatTime(data?.officialAt);

  return (
    <section aria-label="単勝オッズ" className="mb-4 overflow-hidden rounded-lg" style={{ border: "1px solid rgba(34,197,94,0.3)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2" style={{ backgroundColor: "rgba(34,197,94,0.08)" }}>
        <h3 className="text-sm font-bold text-white">単勝オッズ（3分ごとに確認）</h3>
        <span className="text-[11px] text-gray-300">{officialAt && <strong className="text-amber-200">{officialAt} 時点のオッズ</strong>} {fetchedAt ? `確認: ${fetchedAt}` : "取得待ち"}</span>
      </div>
      <div className="flex flex-wrap gap-2 border-t px-4 py-2 text-xs text-gray-200" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
        <span>馬場: <strong className="text-amber-200">{trackConditionLabel(data?.trackCondition) ?? "未発表"}</strong></span>
        <span>天候: <strong>{data?.weather ?? "未発表"}</strong></span>
        <span>馬体重: <strong>{hasWeights ? "発表済み" : "未発表"}</strong></span>
      </div>
      {isError && <p className="px-4 py-2 text-xs text-red-300">オッズを読み込めませんでした。自動で再試行します。</p>}
      {!hasOdds && !isError && <p className="px-4 py-3 text-xs text-gray-400">オッズは未発表、または未取得です。</p>}
      {horses.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2">
          {horses.map(horse => (
            <li key={horse.horseNumber} className="flex items-center gap-2 border-t px-4 py-1.5 text-xs" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
              <span className="w-5 shrink-0 text-right font-bold text-white">{horse.horseNumber}</span>
              <span className="min-w-0 flex-1 truncate text-gray-200">{horse.horseName}</span>
              <span className="shrink-0 text-[11px] text-gray-300">{hasWeights ? formatHorseWeight(horse.horseWeight, horse.horseWeightDiff) : ""}</span>
              <span className="shrink-0 text-gray-400">{horse.popularity ? `${horse.popularity}人気` : ""}</span>
              <span className="w-16 shrink-0 text-right font-mono font-bold" style={{ color: "#fbbf24" }}>{horse.odds && horse.odds > 0 ? `${horse.odds.toFixed(1)}倍` : "—"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
