export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.assign("/login");
    }
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data as T;
}

export function splitCustomLines(value: string) {
  if (!value) return [];
  return value.replace(/\r/g, "").replace(/\n$/, "").split("\n");
}
