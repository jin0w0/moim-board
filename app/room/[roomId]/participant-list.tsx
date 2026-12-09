"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Participant } from "@/lib/moim";

const FAILED = "요청을 처리하지 못했습니다. 다시 시도해 주세요.";

/**
 * The room's Participants in entry order. A Participant (not a Viewer) gets
 * a `×` per name for Participant Removal, themself included, after a confirm
 * dialog. The list reloads afterwards, also when the target was already
 * removed elsewhere.
 */
export function ParticipantList({
  roomId,
  participants,
  meId,
}: {
  roomId: string;
  participants: Participant[];
  meId: string | undefined;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function remove(target: Participant) {
    const self = target.id === meId;
    const question = self
      ? "나를 참여자에서 삭제할까요?\n내 가능 시간이 모두 사라지고 관람자가 됩니다."
      : `"${target.nickname}" 참여자를 삭제할까요?\n이 참여자의 가능 시간도 함께 사라집니다.`;
    if (!window.confirm(question)) return;

    setPendingId(target.id);
    try {
      const response = await fetch(`/api/rooms/${roomId}/participants/${target.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.error === "has_tasks") {
          window.alert(`담당 할 일 ${data.taskCount}개를 먼저 삭제하세요.`);
        } else if (data.error === "participant_not_found") {
          window.alert("이미 삭제된 참여자입니다.");
        } else if (data.error === "viewer") {
          window.alert("입장한 참여자만 참여자를 삭제할 수 있습니다.");
        } else {
          window.alert(FAILED);
        }
      }
      router.refresh();
    } catch {
      window.alert(FAILED);
    }
    setPendingId(null);
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">참여자 {participants.length}명</h2>
      {participants.length === 0 ? (
        <p className="text-sm text-zinc-500">아직 입장한 참여자가 없습니다.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {participants.map((p) => (
            <li
              key={p.id}
              className={`flex items-center gap-1 rounded-full py-1 text-sm break-all ${
                meId ? "pr-1 pl-3" : "px-3"
              } ${
                p.id === meId
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "bg-zinc-100 dark:bg-zinc-800"
              }`}
            >
              {p.nickname}
              {meId && (
                <button
                  type="button"
                  onClick={() => void remove(p)}
                  disabled={pendingId !== null}
                  aria-label={`${p.nickname} 참여자 삭제`}
                  title="참여자 삭제"
                  className="flex size-5 items-center justify-center rounded-full opacity-60 hover:bg-zinc-500/20 hover:opacity-100 disabled:opacity-30"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
