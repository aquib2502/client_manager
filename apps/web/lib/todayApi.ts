import { request } from "./clientsApi";
import type { FollowUpDto, PolicyDto } from "./policiesApi";

export type TodayItem = PolicyDto & { lastFollowUp: FollowUpDto | null };

export interface TodayData {
  today: string;
  windowDays: number;
  counts: { reminders: number; overdue: number; dueSoon: number };
  reminders: TodayItem[];
  overdue: TodayItem[];
  dueSoon: TodayItem[];
}

export const getToday = (fetcher?: typeof fetch) => request<TodayData>("/api/today", {}, fetcher);
