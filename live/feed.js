import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

export async function feed(html) {
  const path = "/" + randomUUID() + "/";
  const clients = new Set(),
    history = [];
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    if (req.url === "/favicon.ico") {
      res.writeHead(204).end();
      return;
    }
    if (
      req.headers.host ===
        server.address().address + ":" + server.address().port &&
      req.method === "GET"
    ) {
      if (req.url === path) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }
      if (req.url === path + "events") {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const cursor = Number(req.headers["last-event-id"] || 0);
        for (const line of history.slice(cursor)) res.write(line);
        clients.add(res);
        res.once("close", () => clients.delete(res));
        return;
      }
    }
    res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: "http://127.0.0.1:" + server.address().port + path,
    connected: () => clients.size > 0,
    publish(event) {
      const prefix = "id: " + (history.length + 1) + "\ndata: ";
      const frame = (value) => prefix + JSON.stringify(value) + "\n\n";
      const line = frame(event);
      history.push(
        event.type === "report" ? frame({ ...event, restored: true }) : line,
      );
      for (const client of clients) client.write(line);
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
export function webEvent({ action, query }) {
  return {
    type: "web",
    search: action?.type === "search",
    text:
      action?.queries?.join("\n") ||
      action?.pattern ||
      action?.query ||
      action?.url ||
      query ||
      "",
  };
}
