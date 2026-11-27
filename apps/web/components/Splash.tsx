"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "./BrandMark";

const STEPS = ["Checking your session", "Loading your clients", "Getting today's renewals"];

/**
 * Full-screen loader shown while the session is checked. It says what it is doing, so a slow
 * network reads as progress rather than a frozen app. Pure CSS animation, no libraries.
 */
export function Splash() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      role="status"
      className="fixed inset-0 z-50 grid place-items-center bg-[radial-gradient(ellipse_at_50%_35%,#3a3a72_0%,#2b2b55_45%,#1d1d3d_100%)] text-white"
    >
      <span className="sr-only">Loading...</span>
      <div className="flex flex-col items-center [animation:fade-in_400ms_ease_both]">
        <div className="relative grid place-items-center">
          <span aria-hidden className="absolute size-56 rounded-full bg-[#ff9500]/10 blur-3xl" />
          <span className="splash-mark relative">
            <BrandMark width={210} priority />
          </span>
        </div>
        <div aria-hidden className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-white/10">
          <span className="splash-bar block h-full w-1/3 rounded-full bg-[linear-gradient(90deg,transparent,#ff9500,transparent)]" />
        </div>
        <p aria-hidden key={step} className="mt-3 h-5 text-sm text-white/70 [animation:fade-in_300ms_ease_both]">
          {STEPS[step]}...
        </p>
      </div>
    </div>
  );
}
