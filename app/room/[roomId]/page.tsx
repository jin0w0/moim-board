import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";
import { getMoimBoard } from "@/lib/server/board";
import { readSessionCookie } from "@/lib/server/session";
import { AvailabilityLayout } from "./availability-layout";
import { BestWindowsPanel } from "./best-windows-panel";
import { CopyLinkButton } from "./copy-link-button";
import { EntryPanel } from "./entry-panel";
import { Heatmap } from "./heatmap";
import { MyAvailabilityGrid } from "./my-availability-grid";
import { ParticipantList } from "./participant-list";
import { RoomEditPanel } from "./room-edit-panel";
import { RoomRefresher } from "./room-refresher";
import { UnsavedChangesProvider } from "./unsaved-changes";
import { TaskBoard } from "./task-board";

export default function RoomPage({ params }: PageProps<"/room/[roomId]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <Suspense fallback={<p className="text-zinc-500">방을 불러오는 중…</p>}>
        <Room params={params} />
      </Suspense>
    </main>
  );
}

// Per-request data: everything runtime (params, cookies, DB, clock) stays
// inside the Suspense boundary above, as cacheComponents requires.
async function Room({ params }: Pick<PageProps<"/room/[roomId]">, "params">) {
  const { roomId } = await params;
  await io(); // the application module reads the clock
  const sessionToken = await readSessionCookie(roomId);
  const view = await getMoimBoard().getRoomView(roomId, sessionToken);
  if (!view) notFound();
  const { room, participants, me } = view;

  return (
    <UnsavedChangesProvider>
      <RoomRefresher />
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
        {me && <RoomEditPanel room={room} slotAvailability={view.slotAvailability} />}
      </header>
      <EntryPanel roomId={room.id} me={me} />
      <AvailabilityLayout
        myGrid={
          me && (
            <MyAvailabilityGrid
              key={me.id}
              roomId={room.id}
              range={room}
              initial={view.myAvailability}
            />
          )
        }
        heatmap={
          <Heatmap
            range={room}
            participants={participants}
            slotAvailability={view.slotAvailability}
            meId={me?.id}
          />
        }
        bestWindows={
          <BestWindowsPanel windows={view.bestWindows} participantCount={participants.length} />
        }
      />
      <ParticipantList roomId={room.id} participants={participants} meId={me?.id} />
      <TaskBoard
        roomId={room.id}
        tasks={view.tasks}
        participants={participants}
        me={me}
      />
    </UnsavedChangesProvider>
  );
}
