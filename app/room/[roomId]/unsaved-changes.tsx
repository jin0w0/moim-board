"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Room-level "unsaved changes" state: the availability grid reports whether it
 * has unsaved edits, and in-page actions that would discard them (leaving the
 * room) ask for confirmation first. beforeunload covers real navigations only.
 */
type UnsavedChanges = {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
};

const UnsavedChangesContext = createContext<UnsavedChanges>({
  dirty: false,
  setDirty: () => {},
});

export const DISCARD_UNSAVED_MESSAGE = "저장하지 않은 가능 시간 변경이 사라집니다. 나가시겠습니까?";

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  return (
    <UnsavedChangesContext.Provider value={{ dirty, setDirty }}>
      {children}
    </UnsavedChangesContext.Provider>
  );
}

/** Reports `dirty` to the room while the calling component is mounted. */
export function useReportUnsavedChanges(dirty: boolean) {
  const { setDirty } = useContext(UnsavedChangesContext);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}

/**
 * Returns a check to call before an in-page action that discards unsaved
 * edits: `true` if there are none or the user confirms.
 */
export function useConfirmDiscardUnsaved(): () => boolean {
  const { dirty } = useContext(UnsavedChangesContext);
  return () => !dirty || window.confirm(DISCARD_UNSAVED_MESSAGE);
}
