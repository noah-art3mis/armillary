import { benchmark } from "../bench/collections.js";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { z } from "zod";
import { createProviders } from "./providers/index.js";
import { averitecCases, averitecReference } from "../bench/averitec.js";
import { library } from "./library.js";

const nonempty = z.string().trim().min(1);
const budget = z.number().nonnegative().nullable().optional();
const submission = z
  .strictObject({
    provider: z.enum(["airport", "openrouter", "chatgpt"]),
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
              }[file.name.split(".").pop().toLowerCase()],
          })),
      )
      .default([]),
    budget,
  })
  .refine(
    ({
      provider,
      modelId,
      searchProvider,
      text,
      files,
      time,
      place,
      endPublishedDate,
    }) =>
      provider === "airport"
        ? !modelId &&
          !searchProvider &&
          !files.length &&
          !text &&
          !time &&
          !place &&
          !endPublishedDate
        : !!(text.trim() || files.length),
  );
const action = z
  .strictObject({
    action: z.enum(["pause", "resume", "message", "stop", "pursue"]),
    target: nonempty.optional(),
    text: nonempty.optional(),
    budget,
  })
  .refine((v) => v.action !== "message" || v.text);
const pages = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/app.css", ["app.css", "text/css"]],
]);
export async function serve({ dir, collectionDir = dir, env = process.env }) {
  const server = createServer();
  server.listen(Number(env.ARMILLARY_PORT ?? 0), "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port,
    origin = "http://" + host;
  let providers, app;
  try {
    providers = await createProviders({ dir, origin, env });
    app = library({
      dir: join(dir, "cases"),
      defer: true,
      providers,
      apiKey: env.EXA_API_KEY,
    });
  } catch (error) {
    server.close();
    throw error;
  }
  server.on("request", async (req, res) => {
    const reply = (status, value) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(value));
    };
    const deny = () =>
      reply(403, { error: "Open Armillary from its local address." });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    try {
      if (
        req.headers.host !== host ||
        !req.url.startsWith("/") ||
        req.url.startsWith("//")
      )
        return deny();
      const url = new URL(req.url, origin);
      if (url.origin !== origin) return deny();
      const path = url.pathname,
        method = req.method;
      if (
        path !== "/auth/callback" &&
        ((req.headers.origin && req.headers.origin !== origin) ||
          !["none", "same-origin", undefined].includes(
            req.headers["sec-fetch-site"],
          ))
      )
        return deny();
      if (await providers.authorize(req, res)) return;
      if (method === "GET" && pages.has(path)) {
        const [name, mime] = pages.get(path);
        const bytes = await readFile(
          new URL("../dist/local/" + name, import.meta.url),
        );
        res.writeHead(200, { "Content-Type": mime + "; charset=utf-8" });
        res.end(bytes);
        return;
      }
      const dataset = path.match(
        /^\/api\/(druid|multifc-(?:dev|test|train))(?:\/([\w-]+))?$/,
      );
      if (method === "GET" && dataset) {
        try {
          const result = benchmark(collectionDir, dataset[1], dataset[2]);
          return result
            ? reply(200, result)
            : reply(404, { error: "Reference unavailable" });
        } catch {
          return reply(503, { error: "Dataset unavailable" });
        }
      }
      const reference = path.match(/^\/api\/averitec\/(\d+)$/);
      if (method === "GET" && reference) {
        try {
          const row = averitecReference(collectionDir, Number(reference[1]));
          if (row) return reply(200, row);
        } catch {
          // The local file may contain only blind claims.
        }
        return reply(404, { error: "Reference unavailable" });
      }
      if (method === "GET" && path === "/api/averitec") {
        try {
          return reply(200, averitecCases(collectionDir));
        } catch {
          return reply(503, {
            error:
              "Check that ~/.armillary/averitec-dev.json contains the AVeriTeC development set.",
          });
        }
      }
      if (method === "GET" && path === "/api/config")
        return reply(200, {
          cases: app.list(),
          login: "/auth/chatgpt",
          searchProviders: [
            {
              id: "exa",
              label: "Exa",
              available: Boolean(env.EXA_API_KEY?.trim()),
            },
          ],
          providers: [
            { id: "airport", label: "Airport example", available: true },
            ...(await providers.options()),
          ],
        });
      if (method !== "GET" && req.headers.origin !== origin) return deny();
      if (
        method === "POST" &&
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return deny();
      if (method === "POST" && path === "/api/cases") {
        const controller = new AbortController();
        res.once("close", () => {
          if (!res.writableFinished) controller.abort();
        });
        const result = await app.create(
          submission.parse(await json(req)),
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
          const unsubscribe = app.watch(
            id,
            (state) => {
              res.write("data: " + JSON.stringify(state) + "\n\n");
              if (state.status !== "running") res.end();
            },
            url.searchParams.get("start"),
          );
          res.once("close", unsubscribe);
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
            return reply(200, await app.act(id, action.parse(await json(req))));
          if (method === "DELETE") {
            await app.remove(id);
            return reply(204);
          }
        }
      }
      reply(404, { error: "Page unavailable." });
    } catch (error) {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (error.message === "Unknown investigation")
        return reply(404, { error: "Investigation not found." });
      reply(400, {
        error:
          "Could not complete this request. Check the submission, provider and current case status.",
      });
    }
  });
  return {
    origin,
    async close() {
      server.close();
      server.closeAllConnections();
      await app.close();
    },
  };
}
