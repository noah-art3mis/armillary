import { PublicError } from "../domain/rejection.ts";
import { createResearch } from "../adapters/research/index.ts";
import { localKeys } from "./keys.ts";
import type { AddressInfo } from "node:net";
import {
  acceptsRequest,
  browserHeaders,
  sendJson,
} from "../adapters/http/browser.ts";
import { readJson, requestFailed } from "../adapters/http/errors.ts";
import { benchmark } from "../bench/collections.ts";
import { createServer } from "node:http";
import { once } from "node:events";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { pages, caseRequest, servePage } from "../adapters/http/routes.ts";
import { createProviders } from "../adapters/openrouter/index.ts";
import { averitecCases, averitecReference } from "../bench/averitec.ts";
import { openCases } from "../adapters/workspace.ts";

export async function serve({
  dir,
  collectionDir = dir,
  env = process.env,
  container = false,
  verifyFetch,
}: {
  dir: string;
  collectionDir?: string;
  env?: NodeJS.ProcessEnv;
  container?: boolean;
  verifyFetch?: typeof fetch;
}) {
  const server = createServer();
  server.listen(
    Number(env.ARMILLARY_PORT ?? 0),
    container ? "0.0.0.0" : "127.0.0.1",
  );
  await once(server, "listening");
  const host = "127.0.0.1:" + (server.address() as AddressInfo).port,
    origin = "http://" + host;
  let keys: ReturnType<typeof localKeys>,
    providers: Awaited<ReturnType<typeof createProviders>>,
    app: ReturnType<typeof openCases>;
  try {
    keys = localKeys(dir, env, verifyFetch);
    providers = await createProviders({ env: keys.runtime });
    app = openCases({
      claimIndex: env.ARMILLARY_CLAIM_INDEX,
      dir: join(dir, "cases"),
      defer: true,
      providers,
      checkSession(provider) {
        if (
          provider === "openrouter" &&
          Object.values(keys.status).includes("missing")
        )
          throw new PublicError(
            "Live investigations require OpenRouter for the AI model and Exa for web search. Connect both in Settings.",
          );
      },
      research: ({ dir }) =>
        createResearch({
          dir,
          get apiKey() {
            return keys.runtime.ARMILLARY_EXA_API_KEY;
          },
        }),
    });
  } catch (error) {
    server.close();
    throw error;
  }
  server.on("request", async (req, res) => {
    const reply = (status: number, value?: unknown) =>
      sendJson(res, status, value);
    const deny = () =>
      reply(403, { error: "Open Armillary from its local address." });
    browserHeaders(res);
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
      if (!acceptsRequest(req, origin)) return deny();
      if (method === "GET" && pages.has(path)) {
        return await servePage(req, res, path, origin);
      }
      const dataset = path.match(
        /^\/api\/(factck|druid|multifc-(?:dev|test|train))(?:\/([\w-]+))?$/,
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
      if (method === "POST" && path === "/api/keys") {
        const controller = new AbortController();
        res.once("close", () => {
          if (!res.writableFinished) controller.abort();
        });
        await keys.save(await readJson(() => json(req)), controller.signal);
        return reply(204);
      }
      if (method === "GET" && path === "/api/config")
        return reply(200, {
          cases: app.titles(),
          localKeys: keys.status,
          searchProviders: [
            {
              id: "exa",
              label: "Exa",
              available: keys.status.exa !== "missing",
            },
          ],
          providers: [
            { id: "airport", label: "Airport example", available: true },
            ...(await providers.options()),
          ],
        });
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
