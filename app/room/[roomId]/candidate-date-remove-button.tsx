"use client";

import { useState } from "react";
import { formatCandidateDate } from "@/lib/moim/format";
import { LAST_DATE_MESSAGE, useRoomRequest } from "./room-request";

const FAILED = "날짜를 삭제하지 못했습니다. 다시 시도해 주세요.";

/**
 * The `×` on a Candidate Date chip of the room edit panel. Asks for
 * confirmation with the number of Participants whose Availability on that
 * date will be lost, then removes the date via
 * DELETE /api/rooms/:roomId/candidate-dates/:date and reloads the room view.
 * Disabled (with the reason as its tooltip) for the room's last date.
 */
export function CandidateDateRemoveButton({
  roomId,
  date,
  participantCount,
  isLast,
}: {
  roomId: string;
  date: string;
  /** Participants with at least one saved Slot on `date`. */
  participantCount: number;
  isLast: boolean;
}) {
  const send = useRoomRequest();
  const [pending, setPending] = useState(false);
  const label = formatCandidateDate(date);

  async function remove() {
    const question =
      `후보 날짜 ${label}: 삭제할까요?\n` +
      `이 날짜에 ${participantCount}명이 입력한 가능 시간이 사라집니다.`;
    if (!window.confirm(question)) return;

    setPending(true);
    const result = await send("DELETE", `/api/rooms/${roomId}/candidate-dates/${date}`, undefined, {
      failed: FAILED,
    });
    if (!result.ok && result.message) window.alert(result.message);
    setPending(false);
  }

  return (
    <button
      type="button"
      onClick={() => void remove()}
      disabled={isLast || pending}
      aria-label={`${label} 후보 날짜 삭제`}
      aria-describedby={isLast ? "room-edit-last-date" : undefined}
      title={isLast ? LAST_DATE_MESSAGE : "후보 날짜 삭제"}
      className="flex size-5 items-center justify-center rounded-full opacity-60 hover:bg-zinc-500/20 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30"
    >
      ×
    </button>
  );
}
