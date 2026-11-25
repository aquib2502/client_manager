import { request } from "./clientsApi";

export interface Settings {
  todayWindowDays: number;
}

export const getSettings = (fetcher?: typeof fetch) =>
  request<Settings>("/api/settings", {}, fetcher);

export const saveSettings = (settings: Settings, fetcher?: typeof fetch) =>
  request<Settings>(
    "/api/settings",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    },
    fetcher,
  );
