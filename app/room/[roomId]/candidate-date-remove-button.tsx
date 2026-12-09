"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatCandidateDate } from "@/lib/moim/format";

const FAILED = "날짜를 삭제하지 못했습니다. 다시 시도해 주세요.";
export const LAST_DATE_REASON = "후보 날짜는 1개 이상 있어야 해서 마지막 날짜는 삭제할 수 없습니다.";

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
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const label = formatCandidateDate(date);

  async function remove() {
    const question =
      `후보 날짜 ${label}: 삭제할까요?\n` +
      `이 날짜에 ${participantCount}명이 입력한 가능 시간이 사라집니다.`;
    if (!window.confirm(question)) return;

    setPending(true);
    try {
      const response = await fetch(`/api/rooms/${roomId}/candidate-dates/${date}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.error === "last_date") window.alert(LAST_DATE_REASON);
        else if (data.error === "viewer")
          window.alert("입장한 참여자만 방을 수정할 수 있습니다.");
        else window.alert(FAILED);
      }
      router.refresh();
    } catch {
      window.alert(FAILED);
    }
    setPending(false);
  }

  return (
    <button
      type="button"
      onClick={() => void remove()}
      disabled={isLast || pending}
      aria-label={`${label} 후보 날짜 삭제`}
      aria-describedby={isLast ? "room-edit-last-date" : undefined}
      title={isLast ? LAST_DATE_REASON : "후보 날짜 삭제"}
      className="flex size-5 items-center justify-center rounded-full opacity-60 hover:bg-zinc-500/20 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30"
    >
      ×
    </button>
  );
}
