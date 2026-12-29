// `VITE_API_URL` is set explicitly for local dev via `.env.local` (see
// `.env.example`) and for the isolated E2E backend via `.env.e2e` — both
// point at a different origin than the frontend itself. When neither is
// set (every production/Netlify build: `.env.local` is untracked and no
// `VITE_API_URL` is configured in Netlify's build environment), this must
// fall back to "" — a relative path, resolved by the browser against
// whatever origin served the page — not a hardcoded absolute URL. The
// deployed frontend and the Netlify Function it calls share one origin
// (netlify.toml routes `/api/*` to the function), so "" + "/api/..." is
// exactly the request the backend is actually reachable at.
const API_URL = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public issues?: Array<{ path: string; message: string }>,
  ) {
    super(message);
  }
}

function readCookie(name: string): string | undefined {
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match?.split("=")[1];
}

const SAFE_METHODS = new Set(["GET", "HEAD"]);

interface RequestOptions {
  method?: string;
  body?: unknown;
}

/**
 * Thin fetch wrapper for the real backend (see backend/src/app.ts):
 * - `credentials: "include"` so the httpOnly session cookie round-trips
 *   cross-origin (frontend on :5173, API on :4000 in dev).
 * - Echoes the `csrf_token` cookie back as a header on mutating requests —
 *   the backend's double-submit check requires both to match (see
 *   backend/src/middleware/csrf.ts). Reading it is safe: that cookie is
 *   deliberately not httpOnly specifically so this can work.
 */
async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (!SAFE_METHODS.has(method)) {
    const csrfToken = readCookie("csrf_token");
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    credentials: "include",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : undefined;

  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? res.statusText, data?.issues);
  }

  return data as T;
}

/**
 * Multipart POST (Phase 8 payment-evidence upload) — deliberately not
 * routed through `request()` above, since a `FormData` body must never get
 * a manually-set `Content-Type` header (the browser sets the correct
 * multipart boundary itself only when left alone).
 */
async function postForm<T>(path: string, formData: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  const csrfToken = readCookie("csrf_token");
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;

  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers,
    credentials: "include",
    body: formData,
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : undefined;

  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? res.statusText, data?.issues);
  }

  return data as T;
}

/** Fetches a binary response (Phase 8 payment-evidence retrieval) as a Blob — never rendered as `inline` HTML/script, just handed to the caller to build an object URL for download/preview. */
async function getBlob(path: string): Promise<Blob> {
  const res = await fetch(`${API_URL}${path}`, { method: "GET", credentials: "include" });
  if (!res.ok) {
    const isJson = res.headers.get("content-type")?.includes("application/json");
    const data = isJson ? await res.json() : undefined;
    throw new ApiError(res.status, data?.error ?? res.statusText);
  }
  return res.blob();
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  postForm,
  getBlob,
};
