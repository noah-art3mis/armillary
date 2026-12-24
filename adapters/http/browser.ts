import type { IncomingMessage, ServerResponse } from "node:http";
// Each server checks its own authority and decides which pages allow direct navigation.
export function acceptsRequest(
  { headers, method }: IncomingMessage,
  origin: string,
) {
  if (
    !["same-origin", "none", undefined].includes(
      headers["sec-fetch-site"] as string | undefined,
    )
  )
    return false;
  if ((method !== "GET" || headers.origin) && headers.origin !== origin)
    return false;
  return (
    method !== "POST" ||
    headers["content-type"]?.split(";")[0] === "application/json"
  );
}

export function browserHeaders(res: ServerResponse, extraPolicy?: string) {
  const policy =
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    extraPolicy ? policy + "; " + extraPolicy : policy,
  );
}

export function sendJson(res: ServerResponse, status: number, value?: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value));
}
