import type { AddressInfo } from "node:net";
import { readJson, requestFailed } from "../adapters/http/errors.ts";
import { benchmark } from "../bench/collections.js";
import { createServer } from "node:http";
import { once } from "node:events";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { pages, caseRequest, servePage } from "../adapters/http/routes.ts";
import { createProviders } from "../adapters/openrouter/index.ts";
import { averitecCases, averitecReference } from "../bench/averitec.js";
import { openCases } from "../adapters/workspace.ts";

export async function serve({
  dir,
  collectionDir = dir,
  env = process.env,
}: {
  dir: string;
  collectionDir?: string;
  env?: NodeJS.ProcessEnv;
}) {
  const server = createServer();
  server.listen(Number(env.ARMILLARY_PORT ?? 0), "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + (server.address() as AddressInfo).port,
    origin = "http://" + host;
  let providers: Awaited<ReturnType<typeof createProviders>>,
    app: ReturnType<typeof openCases>;
  try {
    providers = await createProviders({ env });
    app = openCases({
      dir: join(dir, "cases"),
      defer: true,
      providers,
      apiKey: env.ARMILLARY_EXA_API_KEY,
    });
  } catch (error) {
    server.close();
    throw error;
  }
  server.on("request", async (req, res) => {
    const reply = (status: number, value?: unknown) => {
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
        !req.url!.startsWith("/") ||
        req.url!.startsWith("//")
      )
        return deny();
      const url = new URL(req.url!, origin);
      if (url.origin !== origin) return deny();
      const path = url.pathname,
        method = req.method;
      if (
        (req.headers.origin && req.headers.origin !== origin) ||
        !["none", "same-origin", undefined].includes(
          req.headers["sec-fetch-site"] as string | undefined,
        )
      )
        return deny();
      if (method === "GET" && pages.has(path)) {
        return await servePage(req, res, path, origin);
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
          cases: app.titles(),
          searchProviders: [
            {
              id: "exa",
              label: "Exa",
              available: Boolean(env.ARMILLARY_EXA_API_KEY?.trim()),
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
      return await caseRequest({
        app,
        req,
        res,
        url,
        reply,
        read: () => readJson(() => json(req)),
      });
    } catch (error) {
      requestFailed(error, res, reply);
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
