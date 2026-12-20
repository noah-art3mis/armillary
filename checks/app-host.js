// Local test host. Only the fictional airport is accessible from the iframe.
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { createArmillary } from "../mcp/application.js";
import script from "./fixtures/airport.json" with { type: "json" };

const root = "/" + randomUUID() + "/";
const session = randomUUID();
const client = new Client({ name: "fixture", version: "1" });
const [a, b] = InMemoryTransport.createLinkedPair();
const app = createArmillary({
  dir: mkdtempSync(tmpdir() + "/armillary-demo-"),
  remote: true,
});
await Promise.all([app.connect(a), client.connect(b)]);
const call = async ([name, args]) => {
  const result = await client.callTool({
    name,
    arguments: { session, ...args },
  });
  if (result.isError) throw Error(result.content[0].text);
  return result;
};
const uri = (await client.listTools()).tools.find(
  (t) => t.name === "start_investigation",
)._meta.ui.resourceUri;
const view = (await client.readResource({ uri })).contents[0].text;
const start = await call(script[0]);
const bridge = (
  await build({ entryPoints: ["checks/bridge.js"], bundle: true, write: false })
).outputFiles[0].text;
const html = `<!doctype html><meta charset="utf-8"><title>Armillary · Test host</title>
<style>body{margin:0;background:#080a0f;color:white;font:16px system-ui}header{padding:8px}button{margin-left:1em}iframe{display:block;width:100%;height:calc(100dvh - 50px);border:none}</style>
<header>North Bay Airport · Fictional case<button id="continue">Next step</button><button id="finish">Finish</button></header>
<iframe title="Armillary" sandbox="allow-scripts allow-downloads"></iframe><script src="bridge.js"></script>`;
let next = 1;
const server = createServer(async (req, res) => {
  const host = "127.0.0.1:" + server.address().port;
  if (
    req.headers.host !== host ||
    !req.url.startsWith(root) ||
    req.method !== "GET"
  )
    return res.writeHead(404).end();
  const path = req.url.slice(root.length);
  res.setHeader("Cache-Control", "no-store");
  try {
    if (path === "bridge.js")
      return res
        .writeHead(200, { "content-type": "text/javascript" })
        .end(bridge);
    if (path === "view")
      return res.writeHead(200, { "content-type": "text/html" }).end(view);
    if (path === "")
      return res.writeHead(200, { "content-type": "text/html" }).end(html);
    const send = (data) =>
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify(data));
    if (path === "start")
      return send(next === 1 ? start : await call(["open_graph", {}]));
    if (path === "continue" || path === "finish") {
      while (next < script.length) {
        await call(script[next++]);
        if (path === "continue") break;
      }
      return send({ done: next === script.length });
    }
    if (/^read\?after=\d+$/.test(path))
      return send(
        await call(["read_graph", { after: Number(path.split("=")[1]) }]),
      );
    res.writeHead(404).end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
server.listen(0, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + server.address().port + root),
);
