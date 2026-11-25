"use client";

import { useEffect } from "react";

/** Message with an Undo button; calls onDone after `seconds` if Undo was not pressed. */
export function UndoToast({
  message,
  onUndo,
  onDone,
  seconds = 6,
}: {
  message: string;
  onUndo: () => void;
  onDone: () => void;
  seconds?: number;
}) {
  useEffect(() => {
    const timer = setTimeout(onDone, seconds * 1000);
    return () => clearTimeout(timer);
  }, [onDone, seconds]);

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-20 z-30 mx-auto flex max-w-md items-center justify-between rounded-xl bg-slate-900 px-4 py-2 text-white shadow-lg"
    >
      <span className="text-sm">{message}</span>
      <button type="button" onClick={onUndo} className="min-h-11 px-2 text-sm font-bold text-teal">
        Undo
      </button>
    </div>
  );
}
