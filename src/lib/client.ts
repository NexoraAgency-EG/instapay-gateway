export { localize } from "./messages";

export const whatsappShare = (link: string) => `https://wa.me/?text=${encodeURIComponent(link)}`;

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; code?: string };

export async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<ApiResult<T>> {
  const isForm = options.body instanceof FormData;
  try {
    const res = await fetch(path, {
      method: options.method ?? "GET",
      cache: "no-store",
      headers: {
        ...(options.body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: isForm
        ? (options.body as FormData)
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return {
      ok: false,
      status: res.status,
      error: data.error || "Something went wrong. Try again.",
      code: data.code,
    };
  } catch {
    return { ok: false, status: 0, error: "No connection. Try again." };
  }
}
