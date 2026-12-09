"use client";

import { useEffect, useState } from "react";

type CopyState = "idle" | "copied" | "failed";

/** Copies this room's absolute URL to the clipboard. */
export function CopyLinkButton({ roomId }: { roomId: string }) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    const url = `${window.location.origin}/room/${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <span role="status" className="text-sm text-zinc-500">
        {state === "copied" && "링크를 복사했습니다"}
        {state === "failed" && "복사하지 못했습니다. 주소창의 링크를 복사해 주세요."}
      </span>
      <button
        type="button"
        onClick={copy}
        className="h-10 rounded-md bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        링크 복사
      </button>
    </div>
  );
}
