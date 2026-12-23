const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";
const TOKEN_KEY = "bogcha_token";

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, data: unknown) {
    super(errorMessage(data) || `Xatolik (${status})`);
    this.status = status;
    this.data = data;
  }
}

/** DRF xatolarini bitta matnga aylantiradi. */
function errorMessage(data: unknown): string {
  if (data == null) return "";
  if (typeof data !== "object") return String(data);
  if (Array.isArray(data)) return data.map(errorMessage).filter(Boolean).join(", ");
  const d = data as Record<string, unknown>;
  if (typeof d.detail === "string") return d.detail;
  // {"items": {"0": {"left_at": ["..."]}}} kabi ichma-ich xatolar — faqat matnlarni olamiz
  return Object.values(d).map(errorMessage).filter(Boolean).join("; ");
}

export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  const headers: Record<string, string> = isForm ? {} : { "Content-Type": "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Token ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: isForm ? (options.body as FormData) : options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 401) {
    tokenStore.clear();
    if (typeof window !== "undefined" && !location.pathname.startsWith("/login")) location.href = "/login";
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok && res.status !== 409) throw new ApiError(res.status, data);
  return data as T;
}
