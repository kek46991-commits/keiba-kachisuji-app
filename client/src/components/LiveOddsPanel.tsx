import { trpc } from "@/lib/trpc";

export function useLiveOdds(raceId: string | null | undefined) {
  return trpc.liveOdds.getByRace.useQuery(
    { raceId: raceId ?? "" },
    { enabled: Boolean(raceId), refetchInterval: 30_000, refetchIntervalInBackground: false },
  );
}

export function LiveOddsPanel({ raceId }: { raceId: string | null | undefined }) {
  const { data, isError } = useLiveOdds(raceId);
  if (!raceId) return null;

  const horses = data?.horses.filter(horse => horse.odds && horse.odds > 0) ?? [];
  const fetchedAt = data?.fetchedAt
    ? new Date(data.fetchedAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Tokyo" })
    : null;

  return (
    <section aria-label="単勝オッズ" className="mb-4 overflow-hidden rounded-lg" style={{ border: "1px solid rgba(34,197,94,0.3)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2" style={{ backgroundColor: "rgba(34,197,94,0.08)" }}>
        <h3 className="text-sm font-bold text-white">単勝オッズ（3分ごとに更新）</h3>
        <span className="text-[11px] text-gray-300">{fetchedAt ? `取得: ${fetchedAt}` : "取得待ち"}</span>
      </div>
      {isError && <p className="px-4 py-2 text-xs text-red-300">オッズを読み込めませんでした。自動で再試行します。</p>}
      {horses.length === 0 ? (
        !isError && <p className="px-4 py-3 text-xs text-gray-400">オッズは未発表、または未取得です。</p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2">
          {horses.map(horse => (
            <li key={horse.horseNumber} className="flex items-center gap-2 border-t px-4 py-1.5 text-xs" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
              <span className="w-5 shrink-0 text-right font-bold text-white">{horse.horseNumber}</span>
              <span className="min-w-0 flex-1 truncate text-gray-200">{horse.horseName}</span>
              <span className="text-gray-400">{horse.popularity ? `${horse.popularity}人気` : ""}</span>
              <span className="w-16 text-right font-mono font-bold" style={{ color: "#fbbf24" }}>{horse.odds!.toFixed(1)}倍</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
