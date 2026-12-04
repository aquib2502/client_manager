import type { Outcome, RenewalStatus } from "@cm/shared";
import { request } from "./clientsApi";

export interface PolicyDto {
  id: string;
  clientId: string;
  vehicleId: string | null;
  renewalOfId: string | null;
  policyType: "New" | "Rollover" | null;
  lob: string | null;
  insurer: string | null;
  product: string | null;
  subProduct: string | null;
  policyNo: string | null;
  proposalNo: string | null;
  loginDate: string | null;
  issuanceDate: string | null;
  startDate: string | null;
  endDate: string | null;
  dueDate: string | null;
  netPremium: number | null;
  gstAmt: number | null;
  grossPremium: number | null;
  sumAssured: number | null;
  odPremium: number | null;
  tpPremium: number | null;
  ncbPercent: number | null;
  commissionBasedOn: string | null;
  creditedPremium: number | null;
  paymentMode: string | null;
  premiumPaymentMode: string | null;
  premiumPaymentTerm: number | null;
  policyTerm: number | null;
  associateCode: string | null;
  associateName: string | null;
  rmSaName: string | null;
  bmName: string | null;
  policyCopyStatus: string | null;
  issueStatus: string | null;
  renewalStatus: RenewalStatus;
  notes: string | null;
  refName: string | null;
  refMobile: string | null;
  intermediaryName: string | null;
  createdAt: string;
  updatedAt: string;
  client: { id: string; name: string; mobile: string | null; deleted: boolean };
  vehicle: {
    id: string;
    regNo: string | null;
    regNote: string | null;
    makeModel: string | null;
  } | null;
}

export interface FollowUpDto {
  id: string;
  policyId: string;
  date: string;
  note: string | null;
  outcome: Outcome | null;
  nextReminderDate: string | null;
  createdAt: string;
}

/** What the forms send: plain values; the API cleans and validates them. */
export type PolicyPayload = { clientId?: string; dueDate?: string } & {
  vehicle?: { regNo?: string; makeModel?: string } | null;
  [field: string]: unknown;
};

export interface FollowUpPayload {
  date?: string;
  note?: string;
  outcome?: Outcome | "";
  nextReminderDate?: string;
}

export interface PolicyListParams {
  q?: string;
  status?: string;
  due?: string;
  clientId?: string;
  insurer?: string;
  /** Inclusive due-date range, YYYY-MM-DD. */
  dueFrom?: string;
  dueTo?: string;
  /** Gross premium range in rupees. */
  premiumMin?: number;
  premiumMax?: number;
  page?: number;
  pageSize?: number;
}

const json = (method: string, payload?: unknown): RequestInit =>
  payload === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };

const enc = encodeURIComponent;

export function listPolicies(
  params: PolicyListParams,
  fetcher?: typeof fetch,
): Promise<{ items: PolicyDto[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.status) qs.set("status", params.status);
  if (params.due) qs.set("due", params.due);
  if (params.clientId) qs.set("clientId", params.clientId);
  if (params.insurer) qs.set("insurer", params.insurer);
  if (params.dueFrom) qs.set("dueFrom", params.dueFrom);
  if (params.dueTo) qs.set("dueTo", params.dueTo);
  if (params.premiumMin !== undefined) qs.set("premiumMin", String(params.premiumMin));
  if (params.premiumMax !== undefined) qs.set("premiumMax", String(params.premiumMax));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  const query = qs.toString();
  return request(`/api/policies${query ? `?${query}` : ""}`, {}, fetcher);
}

export const getPolicy = (id: string, fetcher?: typeof fetch) =>
  request<PolicyDto>(`/api/policies/${enc(id)}`, {}, fetcher);

export const createPolicy = (input: PolicyPayload, fetcher?: typeof fetch) =>
  request<PolicyDto>("/api/policies", json("POST", input), fetcher);

export const updatePolicy = (id: string, input: PolicyPayload, fetcher?: typeof fetch) =>
  request<PolicyDto>(`/api/policies/${enc(id)}`, json("PATCH", input), fetcher);

export const deletePolicy = (id: string, fetcher?: typeof fetch) =>
  request<void>(`/api/policies/${enc(id)}`, json("DELETE"), fetcher);

export const restorePolicy = (id: string, fetcher?: typeof fetch) =>
  request<PolicyDto>(`/api/policies/${enc(id)}/restore`, json("POST"), fetcher);

export const renewPolicy = (
  id: string,
  dates?: { startDate?: string; endDate?: string; dueDate?: string },
  fetcher?: typeof fetch,
) => request<PolicyDto>(`/api/policies/${enc(id)}/renew`, json("POST", dates), fetcher);

export const listFollowUps = (policyId: string, fetcher?: typeof fetch) =>
  request<{ items: FollowUpDto[] }>(`/api/policies/${enc(policyId)}/follow-ups`, {}, fetcher).then(
    (r) => r.items,
  );

export const addFollowUp = (policyId: string, input: FollowUpPayload, fetcher?: typeof fetch) =>
  request<FollowUpDto>(`/api/policies/${enc(policyId)}/follow-ups`, json("POST", input), fetcher);

export const deleteFollowUp = (policyId: string, followUpId: string, fetcher?: typeof fetch) =>
  request<void>(
    `/api/policies/${enc(policyId)}/follow-ups/${enc(followUpId)}`,
    json("DELETE"),
    fetcher,
  );
