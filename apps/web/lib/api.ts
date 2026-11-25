export type LoginResult = { ok: true } | { ok: false; message: string };

const NO_CONNECTION = "Can't reach the server. Check your connection.";

export async function login(password: string, fetcher: typeof fetch = fetch): Promise<LoginResult> {
  try {
    const res = await fetcher("/api/auth/login", {
      method: "POST",

      headers: { "Content-Type": "application/json" },

      body: JSON.stringify({ password }),
    });

    if (res.ok) return { ok: true };

    if (res.status === 401) return { ok: false, message: "Wrong password" };

    if (res.status === 429)
      return { ok: false, message: "Too many attempts. Try again in a minute." };

    if (res.status === 503) {
      return { ok: false, message: "App not set up yet. Run set-password on the server." };
    }

    return { ok: false, message: NO_CONNECTION };
  } catch {
    return { ok: false, message: NO_CONNECTION };
  }
}

export async function me(fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    return (await fetcher("/api/auth/me")).ok;
  } catch {
    return false;
  }
}

export async function logout(fetcher: typeof fetch = fetch): Promise<void> {
  try {
    await fetcher("/api/auth/logout", { method: "POST" });
  } catch {
    // Ignore: the user is leaving anyway; the cookie expires on its own.
  }
}

/** Only same-site paths are allowed as a post-login destination (no open redirects). */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/today";
  // Whitespace, control characters and backslashes are stripped or reinterpreted by URL
  // parsers (e.g. a tab inside "//" can turn a path into another site), so refuse them.
  const unsafe = [...next].some((ch) => {
    const code = ch.charCodeAt(0);
    return code <= 32 || code === 127 || code === 92;
  });
  if (unsafe) return "/today";
  try {
    const base = "http://same-site.invalid";
    if (new URL(next, base).origin !== base) return "/today";
  } catch {
    return "/today";
  }
  return next;
}
