"use client";

import { useState, type ReactNode } from "react";

type Tab = "mine" | "all";

/**
 * The room page's availability area.
 * - Participant (`myGrid` given): desktop shows my grid | heatmap | best
 *   windows side by side; mobile switches grid/heatmap with tabs and puts
 *   best windows below.
 * - Viewer (`myGrid` null): heatmap (and best windows) only.
 * Both tab panels stay mounted, so unsaved grid edits survive a tab switch.
 */
export function AvailabilityLayout({
  myGrid,
  heatmap,
  bestWindows,
}: {
  myGrid: ReactNode | null;
  heatmap: ReactNode;
  /** The best-windows (Top 3) panel: right column on desktop, below on mobile. */
  bestWindows?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("mine");
  const hasGrid = myGrid !== null && myGrid !== undefined;

  const columns = hasGrid
    ? bestWindows
      ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_16rem]"
      : "lg:grid-cols-2"
    : bestWindows
      ? "lg:grid-cols-[minmax(0,1fr)_16rem]"
      : "";
  const shown = (panel: Tab) => (!hasGrid || tab === panel ? "" : "hidden lg:block");

  return (
    <div className="flex flex-col gap-4">
      {hasGrid && (
        <div role="tablist" aria-label="시간표 보기" className="flex gap-1 rounded-md bg-zinc-100 p-1 lg:hidden dark:bg-zinc-900">
          {(
            [
              ["mine", "내 입력"],
              ["all", "전체 히트맵"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`h-9 flex-1 rounded text-sm font-medium ${
                tab === value
                  ? "bg-white shadow-sm dark:bg-zinc-800"
                  : "text-zinc-500"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={`grid grid-cols-1 items-start gap-6 ${columns}`}>
        {hasGrid && <div className={`min-w-0 ${shown("mine")}`}>{myGrid}</div>}
        <div className={`min-w-0 ${shown("all")}`}>{heatmap}</div>
        {bestWindows && <div className="min-w-0">{bestWindows}</div>}
      </div>
    </div>
  );
}
