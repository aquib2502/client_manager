export type HealthLabel = "Connected" | "Database down" | "API unreachable";

export async function getHealthLabel(fetcher: typeof fetch = fetch): Promise<HealthLabel> {
  try {
    const res = await fetcher("/api/health");
    const body = (await res.json()) as { ok?: boolean };
    if (res.ok && body.ok === true) return "Connected";
    if (res.status === 503) return "Database down";
    return "API unreachable";
  } catch {
    return "API unreachable";
  }
}
