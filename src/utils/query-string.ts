/** `object` (not `Record<string, ...>`) deliberately — accepts any named params interface without TS's "index signature missing" complaint, while `Object.entries` still gives safe runtime access. */
export function toQueryString(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}
