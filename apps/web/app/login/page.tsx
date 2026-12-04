"use client";

import { ArrowRight, Eye, EyeOff, Lock } from "../../components/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { BrandMark } from "../../components/BrandMark";
import { LoginBackdrop } from "../../components/LoginBackdrop";
import { login, safeNext } from "../../lib/api";

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await login(password);
    if (result.ok) router.replace(safeNext(next));
    else {
      setError(result.message);
      setBusy(false);
    }
  }

  return (
    <form
      method="post"
      onSubmit={onSubmit}
      className="relative w-full overflow-hidden rounded-3xl border border-white/15 bg-white/[0.07] p-6 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_30px_80px_-20px_rgb(0_0_0/0.7)] backdrop-blur-2xl [animation:rise_700ms_cubic-bezier(0.16,1,0.3,1)_200ms_both] sm:p-8"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-24 size-56 rounded-full bg-[#ff9500]/25 blur-3xl"
      />
      <h2 className="text-2xl font-bold">Welcome back</h2>
      <p className="mt-1 mb-6 text-sm text-white/65">Enter your password to continue</p>
      <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-white/85">
        Password
      </label>
      <div className="relative">
        <Lock
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-white/50"
        />
        <input
          id="password"
          placeholder="Enter your password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-13 w-full rounded-xl border border-white/20 bg-black/25 pr-12 pl-11 text-base text-white placeholder:text-white/40 transition focus:border-[#ffb340] focus:shadow-[0_0_0_3px_rgb(255_149_0/0.3)] focus:outline-none"
          required
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-white/60 hover:text-white"
        >
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-[#f4737f]/30 bg-[#f4737f]/12 px-3 py-2 text-sm font-medium text-[#ffc2c8]"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || password.length === 0}
        className="group mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#ffb340,#ff9500)] text-base font-black text-[#2b2b55] shadow-[0_10px_30px_-10px_rgb(255_149_0/0.85)] transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? "Signing in..." : "Log in"}
        {!busy && (
          <ArrowRight
            size={18}
            aria-hidden
            className="transition-transform group-hover:translate-x-0.5"
          />
        )}
      </button>
      <p className="mt-5 text-center text-xs text-white/50">
        Private portal. You stay signed in for 30 days.
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#14142e] text-white">
      <LoginBackdrop />
      {/* Phones: brand, headline and form stacked in the centre. Laptops: two columns. */}
      <div className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col items-center justify-center gap-7 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] lg:grid lg:grid-cols-[1fr_420px] lg:gap-16 lg:px-10">
        <section className="w-full max-w-md text-center lg:max-w-none lg:text-left">
          <div className="mb-4 flex justify-center [animation:fade-in_600ms_ease_both] lg:mb-8 lg:justify-start">
            <BrandMark width={190} priority className="w-[150px] lg:w-[190px]" />
          </div>
          <h1 className="mx-auto max-w-2xl text-[32px] leading-[1.08] font-black [animation:rise_800ms_cubic-bezier(0.16,1,0.3,1)_both] sm:text-5xl lg:mx-0 lg:text-[56px]">
            Every client. Every renewal.{" "}
            <span className="text-[#ff9500]">Right on time.</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[15px] text-white/70 [animation:rise_800ms_cubic-bezier(0.16,1,0.3,1)_120ms_both] lg:mx-0 lg:mt-4 lg:text-lg">
            Your insurance clients, renewals and vehicle deals in one portal. Call, follow up and
            renew from anywhere.
          </p>
        </section>

        <div className="w-full max-w-md lg:max-w-none">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
