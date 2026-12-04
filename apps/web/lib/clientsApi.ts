export interface ClientDto {
  id: string;
  name: string;
  mobile: string | null;
  altMobile: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  /** Live policies of this client (list endpoint only). */
  policyCount?: number;
}

/** What the form sends: plain strings; the API cleans and validates them. */
export interface ClientPayload {
  name: string;
  mobile?: string;
  altMobile?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface DuplicateHit {
  id: string;
  name: string;
  mobile: string | null;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const NO_CONNECTION = "Can't reach the server. Check your connection.";
const SERVER_TROUBLE = "Something went wrong on the server. Try again.";

export async function request<T>(
  path: string,
  init: RequestInit = {},
  fetcher: typeof fetch = fetch,
): Promise<T> {
  let res: Response;
  try {
    res = await fetcher(path, init);
  } catch {
    throw new ApiError(0, "network", NO_CONNECTION);
  }
  if (res.status === 401 && typeof window !== "undefined") window.location.assign("/login");
  if (res.status === 204) return undefined as T;
  let body: {
    error?: { code?: string; message?: string; fields?: Record<string, string> };
  } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      body?.error?.code ?? "server_error",
      body?.error?.message ?? SERVER_TROUBLE,
      body?.error?.fields,
    );
  }
  return body as T;
}

/** Only requests that carry a body may say they are JSON: the server rejects an empty JSON body. */
const jsonInit = (method: string, payload?: unknown): RequestInit =>
  payload === undefined
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };

export interface ClientListParams {
  q?: string;
  page?: number;
  pageSize?: number;
  phone?: "has" | "none";
  renewal?: "open" | "none";
  added?: "month";
  addedFrom?: string;
  addedTo?: string;
  sort?: "newest";
}

export function listClients(
  params: ClientListParams,
  fetcher?: typeof fetch,
): Promise<{ items: ClientDto[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  for (const key of ["phone", "renewal", "added", "addedFrom", "addedTo", "sort"] as const) {
    if (params[key]) qs.set(key, params[key]);
  }
  const query = qs.toString();
  return request(`/api/clients${query ? `?${query}` : ""}`, {}, fetcher);
}

export const getClient = (id: string, fetcher?: typeof fetch) =>
  request<ClientDto>(`/api/clients/${encodeURIComponent(id)}`, {}, fetcher);

export const createClient = (input: ClientPayload, fetcher?: typeof fetch) =>
  request<ClientDto>("/api/clients", jsonInit("POST", input), fetcher);

export const updateClient = (id: string, input: Partial<ClientPayload>, fetcher?: typeof fetch) =>
  request<ClientDto>(`/api/clients/${encodeURIComponent(id)}`, jsonInit("PATCH", input), fetcher);

export const deleteClient = (id: string, fetcher?: typeof fetch) =>
  request<void>(`/api/clients/${encodeURIComponent(id)}`, jsonInit("DELETE"), fetcher);

export const restoreClient = (id: string, fetcher?: typeof fetch) =>
  request<ClientDto>(`/api/clients/${encodeURIComponent(id)}/restore`, jsonInit("POST"), fetcher);

export async function findDuplicates(
  mobile: string,
  fetcher?: typeof fetch,
): Promise<DuplicateHit[]> {
  const res = await request<{ items: DuplicateHit[] }>(
    `/api/clients/duplicates?mobile=${encodeURIComponent(mobile)}`,
    {},
    fetcher,
  );
  return res.items;
}
