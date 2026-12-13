/** Calls an app API route and throws the server's own message when it refuses. */
export async function api<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    // A FormData body names its own content type, with the boundary only the browser knows.
    headers:
      init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json', ...init?.headers }
        : init?.headers,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.success === false) {
    throw new Error(body?.error || `İstek başarısız oldu (HTTP ${res.status}).`);
  }
  return body.data as T;
}

/** crypto.randomUUID exists only in secure contexts; shop devices may open the app over plain HTTP. */
export function newRequestKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
