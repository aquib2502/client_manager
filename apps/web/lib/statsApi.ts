import type { RenewalStatus } from "@cm/shared";
import { request } from "./clientsApi";

/** Live aggregates from GET /api/stats (one round trip for the dashboard and clients page). */
export interface Stats {
  today: string;
  clients: {
    total: number;
    withMobile: number;
    withOpenPolicies: number;
    newByMonth: { month: string; count: number }[];
  };
  policies: {
    total: number;
    byStatus: Record<RenewalStatus, number>;
    byType: { New: number; Rollover: number; unset: number };
    premiumTotal: number;
    premiumOpen: number;
    overdue: number;
    dueSoon: number;
    /** Nineteen months: twelve before the current month, the current one, six after. */
    dueByMonth: { month: string; count: number; premium: number }[];
    topInsurers: { name: string; count: number; premium: number }[];
  };
  followUps: { byWeek: { week: string; count: number }[]; last30Days: number };
  /** Numbers for the chosen dashboard period (inclusive dates). */
  period: {
    from: string;
    to: string;
    days: { day: string; due: number; followUps: number }[];
    due: { count: number; premium: number; byStatus: Record<RenewalStatus, number> };
    followUps: number;
    newClients: number;
    newPolicies: number;
    renewals: number;
  };
}

export interface Facets {
  insurers: { name: string; count: number }[];
  premium: { min: number; max: number; buckets: number[] };
}

export const getStats = (range?: { from: string; to: string }, fetcher?: typeof fetch) =>
  request<Stats>(
    range ? `/api/stats?from=${range.from}&to=${range.to}` : "/api/stats",
    {},
    fetcher,
  );
export const getFacets = (fetcher?: typeof fetch) =>
  request<Facets>("/api/policies/facets", {}, fetcher);
