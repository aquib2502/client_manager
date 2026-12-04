import type { DealStatus } from "@cm/shared";
import { request } from "./clientsApi";

export interface Party {
  clientId: string | null;
  name: string | null;
  mobile: string | null;
  deleted: boolean;
}

export interface DealVehicle {
  id: string;
  regNo: string | null;
  regNote: string | null;
  makeModel: string | null;
  regYear: number | null;
  fuel: string | null;
  kind: string | null;
  engineNo: string | null;
  chassisNo: string | null;
}

export interface ExpenseDto {
  id: string;
  dealId: string;
  date: string | null;
  amount: number;
  category: string | null;
  note: string | null;
}

export interface DealDto {
  id: string;
  status: DealStatus;
  vehicle: DealVehicle;
  seller: Party | null;
  buyer: Party | null;
  buyDate: string | null;
  buyPrice: number | null;
  sellDate: string | null;
  sellPrice: number | null;
  notes: string | null;
  expensesTotal: number;
  costSoFar: number;
  profit: number | null;
  expenseCount: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export type DealDetail = DealDto & { expenses: ExpenseDto[] };

export interface AttachmentDto {
  id: string;
  dealId: string | null;
  kind: "image" | "pdf";
  mime: string;
  sizeBytes: number;
  caption: string | null;
  createdAt: string;
  url: string;
  thumbUrl: string | null;
}

export interface DealSummaryDto {
  inStock: { count: number; invested: number };
  sold: { count: number; profit: number; withoutPrices: number };
}

/** What the forms send: plain values; the API cleans and validates them. */
export type DealPayload = { vehicle?: Record<string, unknown>; [field: string]: unknown };
export type ExpensePayload = Record<string, unknown>;

const json = (method: string, payload?: unknown): RequestInit =>
  payload === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };

const deal = (id: string) => `/api/deals/${encodeURIComponent(id)}`;

export function listDeals(
  params: { status?: string; q?: string; page?: number; pageSize?: number },
  fetcher?: typeof fetch,
): Promise<{ items: DealDto[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.q) qs.set("q", params.q);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  const query = qs.toString();
  return request(`/api/deals${query ? `?${query}` : ""}`, {}, fetcher);
}

export const getDealSummary = (fetcher?: typeof fetch) =>
  request<DealSummaryDto>("/api/deals/summary", {}, fetcher);
export const getDeal = (id: string, fetcher?: typeof fetch) =>
  request<DealDetail>(deal(id), {}, fetcher);
export const createDeal = (input: DealPayload, fetcher?: typeof fetch) =>
  request<DealDetail>("/api/deals", json("POST", input), fetcher);
export const updateDeal = (id: string, input: DealPayload, fetcher?: typeof fetch) =>
  request<DealDetail>(deal(id), json("PATCH", input), fetcher);
export const deleteDeal = (id: string, fetcher?: typeof fetch) =>
  request<void>(deal(id), json("DELETE"), fetcher);
export const restoreDeal = (id: string, fetcher?: typeof fetch) =>
  request<DealDetail>(`${deal(id)}/restore`, json("POST"), fetcher);

export const addExpense = (dealId: string, input: ExpensePayload, fetcher?: typeof fetch) =>
  request<ExpenseDto>(`${deal(dealId)}/expenses`, json("POST", input), fetcher);
export const updateExpense = (
  dealId: string,
  id: string,
  input: ExpensePayload,
  fetcher?: typeof fetch,
) =>
  request<ExpenseDto>(
    `${deal(dealId)}/expenses/${encodeURIComponent(id)}`,
    json("PATCH", input),
    fetcher,
  );
export const deleteExpense = (dealId: string, id: string, fetcher?: typeof fetch) =>
  request<void>(`${deal(dealId)}/expenses/${encodeURIComponent(id)}`, json("DELETE"), fetcher);

export const listAttachments = (dealId: string, fetcher?: typeof fetch) =>
  request<{ items: AttachmentDto[] }>(`${deal(dealId)}/attachments`, {}, fetcher).then(
    (r) => r.items,
  );

export function uploadAttachment(dealId: string, file: File, fetcher?: typeof fetch) {
  const body = new FormData();
  body.append("file", file);
  return request<AttachmentDto>(`${deal(dealId)}/attachments`, { method: "POST", body }, fetcher);
}

export const deleteAttachment = (id: string, fetcher?: typeof fetch) =>
  request<void>(`/api/attachments/${encodeURIComponent(id)}`, json("DELETE"), fetcher);
