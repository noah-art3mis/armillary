import type { IncomingMessage, ServerResponse } from "node:http";
import type { createCases } from "../../application/cases.ts";
import type { Snapshot } from "../../projections/snapshot.ts";
import { encode } from "../../projections/stream.ts";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";
const nonempty = z.string().trim().min(1);
const budget = z.number().nonnegative().nullable().optional();
const fields = z.strictObject({
  provider: z.enum(["airport", "openrouter"]),
  modelId: nonempty.optional(),
  searchProvider: z.literal("exa").optional(),
  endPublishedDate: z.iso.datetime().optional(),
  text: z.string().default(""),
  time: nonempty.optional(),
  place: nonempty.optional(),
  files: z
    .array(
      z
        .strictObject({ name: nonempty, type: z.string(), data: nonempty })
        .transform((file) => ({
          ...file,
          type:
            file.type ||
            {
              md: "text/markdown",
              txt: "text/plain",
              pdf: "application/pdf",
            }[file.name.split(".").pop()!.toLowerCase()]!,
        })),
    )
    .default([]),
  budget,
});
function valid({
  provider,
  modelId,
  searchProvider,
  text,
  files,
  time,
  place,
  endPublishedDate,
}: z.infer<typeof fields>) {
  return provider === "airport"
    ? !modelId &&
        !searchProvider &&
        !files.length &&
        !text &&
        !time &&
        !place &&
        !endPublishedDate
    : !!(text.trim() || files.length);
}
const submission = fields
  .extend({ benchmark: z.literal(true).optional() })
  .refine(valid);
const payer = z.enum(["guest", "personal"]);
const hostedSubmission = fields
  .extend({
    sampleId: z
      .string()
      .regex(/^(?:(?:averitec|factck)-\d+|(?:druid|multifc-dev)-[\w-]+)$/)
      .optional(),
    funding: z.strictObject({ openrouter: payer, exa: payer }).optional(),
  })
  .refine(valid)
  .refine((s) =>
    s.provider === "airport"
      ? !s.funding
      : s.provider === "openrouter" && !!s.funding,
  );

const action = z
  .strictObject({
    action: z.enum(["pause", "resume", "message", "stop", "pursue"]),
    target: nonempty.optional(),
    text: nonempty.optional(),
    budget,
  })
  .refine((v) => v.action !== "message" || v.text);
export const pages = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/app.css", ["app.css", "text/css"]],
  ["/share.png", ["share.png", "image/png"]],
  ["/touch.png", ["touch.png", "image/png"]],
]);
export async function servePage(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  origin: string,
) {
  const [name, mime] = pages.get(path)!;
  const bytes = await readFile(
    new URL("../../dist/local/" + name, import.meta.url),
  );
  if (path !== "/") {
    const tag = '"' + createHash("sha256").update(bytes).digest("hex") + '"';
    res.setHeader("Cache-Control", "public, no-cache");
    res.setHeader("ETag", tag);
    if (req.headers["if-none-match"] === tag) {
      res.writeHead(304);
      res.end();
      return;
    }
  }
  res.writeHead(200, { "Content-Type": mime });
  res.end(
    path === "/" ? bytes.toString().replaceAll("SHARE_ORIGIN", origin) : bytes,
  );
}
export async function caseRequest({
  app,
  req,
  res,
  url,
  read,
  reply,
  hosted = false,
  streamAccess,
}: {
  app: ReturnType<typeof createCases>;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  read: () => unknown;
  reply: (code: number, data?: unknown) => void;
  hosted?: boolean;
  streamAccess?: { active(): boolean; onRevoke(close: () => void): () => void };
}) {
  const { method } = req,
    path = url.pathname;
  if (method === "GET" && path === "/api/cases") return reply(200, app.list());
  if (method === "POST" && path === "/api/cases") {
    const controller = new AbortController();
    res.once("close", () => {
      if (!res.writableFinished) controller.abort();
    });
    const result = await app.create(
      (hosted ? hostedSubmission : submission).parse(await read()),
      controller.signal,
    );
    return reply(201, result);
  }
  const match =
    /^\/api\/cases\/([a-f0-9-]+)(?:\/(events|original\/([\w-]+)))?$/u.exec(
      path,
    );
  if (match) {
    const [, id, resource, event] = match;
    if (method === "GET" && resource === "events") {
      app.get(id);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const frame = encode();
      let blocked = false,
        pending: Snapshot | undefined;
      function close() {
        res.end();
      }
      function send(state: Snapshot) {
        if (res.writableEnded || res.destroyed) return;
        if (streamAccess && !streamAccess.active()) return close();
        if (blocked) {
          pending = state;
          return;
        }
        blocked = !res.write("data: " + frame(state) + "\n\n");
        if (state.status !== "running") close();
        else if (blocked)
          res.once("drain", () => {
            blocked = false;
            const next = pending;
            pending = undefined;
            if (next) send(next);
          });
      }
      const unsubscribe = app.watch(id, send, url.searchParams.get("start"));
      const off = streamAccess?.onRevoke(close);
      res.once("close", () => {
        off?.();
        unsubscribe();
      });
      return;
    }
    if (method === "GET" && event) {
      const { bytes, mime } = await app.original(id, event);
      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Disposition": "attachment",
        "Content-Security-Policy": "sandbox; default-src 'none'",
      });
      res.end(bytes);
      return;
    }
    if (!resource) {
      if (method === "GET") return reply(200, app.get(id));
      if (method === "POST")
        return reply(200, await app.act(id, action.parse(await read())));
      if (method === "DELETE") {
        await app.remove(id);
        return reply(204);
      }
    }
  }
  reply(404, { error: "Page unavailable." });
}
