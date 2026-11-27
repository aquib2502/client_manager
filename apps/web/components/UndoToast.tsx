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
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-50 mx-auto flex max-w-md items-center justify-between gap-3 overflow-hidden rounded-2xl bg-chrome py-1.5 pr-1.5 pl-4 text-white shadow-[var(--shadow-float)] [animation:rise_260ms_cubic-bezier(0.16,1,0.3,1)_both] lg:bottom-8 lg:left-64"
    >
      <span className="text-sm">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="min-h-11 rounded-xl px-4 text-sm font-bold text-accent hover:bg-white/10"
      >
        Undo
      </button>
      <span
        aria-hidden
        className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-accent/80"
        style={{ animation: `shrink ${seconds}s linear forwards` }}
      />
    </div>
  );
}
