import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";
import { getMoimBoard } from "@/lib/server/board";
import { CopyLinkButton } from "./copy-link-button";

export default function RoomPage({ params }: PageProps<"/room/[roomId]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <Suspense fallback={<p className="text-zinc-500">방을 불러오는 중…</p>}>
        <Room params={params} />
      </Suspense>
    </main>
  );
}

// Per-request data: everything runtime (params, DB, clock) stays inside the
// Suspense boundary above, as cacheComponents requires.
async function Room({ params }: Pick<PageProps<"/room/[roomId]">, "params">) {
  const { roomId } = await params;
  await io(); // the application module reads the clock
  const view = await getMoimBoard().getRoomView(roomId);
  if (!view) notFound();
  const { room } = view;

  return (
    <header className="flex flex-col gap-3 border-b border-zinc-200 pb-6 dark:border-zinc-800">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight break-all">{room.title}</h1>
        <CopyLinkButton roomId={room.id} />
      </div>
      <dl className="grid gap-1 text-sm text-zinc-600 sm:grid-cols-[auto_1fr] sm:gap-x-4 dark:text-zinc-400">
        <dt className="font-medium">후보 날짜</dt>
        <dd>{room.candidateDates.map(formatCandidateDate).join(", ")}</dd>
        <dt className="font-medium">시간 범위</dt>
        <dd>
          {formatMinute(room.startMinute)} ~ {formatMinute(room.endMinute)} (한국 시간)
        </dd>
      </dl>
    </header>
  );
}
