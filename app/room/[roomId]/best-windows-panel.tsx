import type { BestWindow } from "@/lib/moim";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";

/**
 * Top 3 Best Windows (최적 시간). Server-safe; re-renders with the room view
 * (after a save and whenever the room view is refetched).
 */
export function BestWindowsPanel({
  windows,
  participantCount,
}: {
  windows: BestWindow[];
  participantCount: number;
}) {
  return (
    <section aria-labelledby="best-windows-heading" className="flex flex-col gap-3">
      <h2 id="best-windows-heading" className="font-semibold">
        최적 시간 Top 3
      </h2>
      {windows.length === 0 ? (
        <p className="text-sm text-zinc-500">아직 입력된 시간이 없습니다</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {windows.map((w, i) => (
            <li
              key={`${w.date}@${w.startMinute}`}
              className="flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800"
            >
              <span className="text-sm font-bold text-zinc-500">{i + 1}</span>
              <div className="flex flex-1 flex-col">
                <span className="text-sm font-medium">{formatCandidateDate(w.date)}</span>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">
                  {formatMinute(w.startMinute)} ~ {formatMinute(w.endMinute)}
                </span>
              </div>
              <span className="text-sm font-semibold whitespace-nowrap">
                {w.availableCount}/{participantCount}명
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
