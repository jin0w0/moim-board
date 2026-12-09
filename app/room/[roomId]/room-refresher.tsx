"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reloads the room view (router.refresh) whenever the window regains focus,
 * so other Participants' changes show up. Rendered once per room page; no
 * periodic polling. Mutations refresh themselves right after saving.
 */
export function RoomRefresher() {
  const router = useRouter();
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);
  return null;
}
