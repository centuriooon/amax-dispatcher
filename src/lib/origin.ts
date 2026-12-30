type HeaderReader = Pick<Headers, "get">;

function normalizeHost(value: string) {
  const host = value.trim().toLowerCase();
  try {
    return new URL(`http://${host}`).host;
  } catch {
    return host;
  }
}

/**
 * Validates browser mutation requests behind TLS-terminating proxies such as Railway.
 * The browser Origin is HTTPS while the internal request URL can be HTTP, so host
 * validation is intentional; Sec-Fetch-Site supplies an additional cross-site guard.
 */
export function hasValidRequestOrigin(requestUrl: string, headers: HeaderReader) {
  const fetchSite = headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return false;
  // Browsers forbid scripts from setting this header. Trust its same-origin
  // assertion even if a proxy replaces every host header with an internal name.
  if (fetchSite === "same-origin") return true;
  const origin = headers.get("origin");
  if (!origin) return true;

  let originUrl: URL;
  let appUrl: URL;
  try {
    originUrl = new URL(origin);
    appUrl = new URL(requestUrl);
  } catch {
    return false;
  }
  if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") return false;

  const hosts = new Set<string>([normalizeHost(appUrl.host)]);
  for (const header of ["host", "x-forwarded-host"]) {
    const values = headers.get(header)?.split(",") ?? [];
    for (const value of values) if (value.trim()) hosts.add(normalizeHost(value));
  }
  return hosts.has(normalizeHost(originUrl.host));
}
