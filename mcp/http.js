import { constants } from "node:os";
import { createArmillary as application } from "./application.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isAbsolute, join } from "node:path";
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

export function listen({
  accounts,
  dir,
  createArmillary = application,
  port = 0,
}) {
  if (!dir || !isAbsolute(dir))
    throw new Error("Expected absolute storage directory");
  if (
    !accounts ||
    typeof accounts !== "object" ||
    Array.isArray(accounts) ||
    !Object.keys(accounts).length ||
    new Set(Object.values(accounts)).size !== Object.keys(accounts).length ||
    Object.entries(accounts).some(
      ([id, token]) =>
        !/^[a-z0-9_-]+$/.test(id) ||
        typeof token !== "string" ||
        !/^[A-Za-z0-9._~+\/-]+=*$/.test(token),
    )
  )
    throw new Error("Invalid accounts");
  const credentials = Object.entries(accounts).map(([account, token]) => ({
    account,
    expected: Buffer.from("Bearer " + token),
  }));
  return createServer(async (req, res) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    if (req.headers.host !== host || req.headers.origin !== undefined)
      return res.writeHead(403).end();
    if (req.url !== "/mcp") return res.writeHead(404).end();
    const supplied = Buffer.from(req.headers.authorization ?? "");
    const principal = credentials.find(
      ({ expected }) =>
        expected.length === supplied.length &&
        timingSafeEqual(expected, supplied),
    );
    if (!principal)
      return res.writeHead(401, { "WWW-Authenticate": "Bearer" }).end();
    if (req.method !== "POST")
      return res.writeHead(405, { Allow: "POST" }).end();
    res.setHeader("Cache-Control", "no-store");
    let stage = "application setup";
    try {
      const server = createArmillary({
        dir: join(dir, principal.account),
        remote: true,
      });
      res.once("close", () => server.close());
      stage = "transport setup";
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      stage = "request handling";
      await transport.handleRequest(req, res);
    } catch (error) {
      const code = error?.code;
      const known =
        typeof code === "string" &&
        (Object.hasOwn(constants.errno, code) || code === "ERR_SQLITE_ERROR");
      console.error(
        `Armillary HTTP failed during ${stage} (${known ? code : "unknown"})`,
      );
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  }).listen(port, "127.0.0.1");
}

if (import.meta.main) {
  process.umask(0o077);
  let accounts;
  try {
    accounts = JSON.parse(process.env.ARMILLARY_ACCOUNTS);
  } catch {
    throw new Error("Invalid accounts JSON");
  }
  const server = listen({
    accounts,
    dir: process.env.ARMILLARY_HTTP_DIR,
    port: Number(process.env.PORT ?? 0),
  });
  server.once("listening", () => {
    console.log(`http://127.0.0.1:${server.address().port}/mcp`);
  });
}
