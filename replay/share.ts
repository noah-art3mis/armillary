import { archive, isReplayArchive } from "./archive.ts";

import type { Archive } from "./archive.ts";

// The graph and skill activations are deterministic projections of events.
// Rebuild both with the archive validator instead of transmitting duplicates.
export async function shareCode(data: Archive) {
  const {
    graph,
    metrics: { activations, ...metrics },
    ...rest
  } = data;
  const stream = new Blob([JSON.stringify({ ...rest, metrics })])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return (
    "armillary1." +
    btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
  );
}
export function linkFor(code: string, base: string) {
  const url = new URL(base);
  url.hash = "run=" + code.slice("armillary1.".length);
  return url.href;
}
export async function shareLink(data: Archive, base: string) {
  return linkFor(await shareCode(data), base);
}
export function readCode(text: string) {
  const code = text.replace(/\s/g, "");
  if (code.startsWith("armillary1."))
    return readLink("#run=" + code.slice("armillary1.".length));
  if (/^https?:/.test(code)) return readLink(new URL(code).hash);
  return Promise.reject(Error("Unknown code"));
}
export async function readLink(hash: string) {
  if (!/^#run=[A-Za-z0-9_-]+$/.test(hash)) throw Error("Invalid link");
  const binary = atob(hash.slice(5).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const data: unknown = await new Response(stream).json();
  if (!isReplayArchive(data)) throw Error("Unknown format");
  return archive(data);
}
