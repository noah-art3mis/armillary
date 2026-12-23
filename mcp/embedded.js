import { protect } from "./tool.js";
import { PublicError } from "../domain/rejection.js";
import {
  getUiCapability,
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { graphEvents } from "./graph.js";

const resourceUri = "ui://armillary/investigation.html";
// Transport connections are short-lived. A reader and writer can be different
// server instances in this process, but must belong to the same storage owner.
const pending = new Map();
function waitForWrite(key, signal) {
  return new Promise((resolve) => {
    signal.throwIfAborted();
    const readers = pending.get(key) ?? new Set();
    const timer = setTimeout(done, 20000);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      readers.delete(done);
      if (!readers.size) pending.delete(key);
      resolve();
    }
    readers.add(done);
    pending.set(key, readers);
    signal.addEventListener("abort", done, { once: true });
  });
}
export function embed(server, { dir, remote, load }) {
  const key = (session) => JSON.stringify([dir, session]);
  const enabled = () =>
    remote ||
    getUiCapability(server.server.getClientCapabilities())?.mimeTypes?.includes(
      RESOURCE_MIME_TYPE,
    );
  registerAppResource(
    server,
    "Armillary",
    resourceUri,
    {
      description:
        "Trace a claim to the evidence and read the investigation log.",
    },
    () => ({
      contents: [
        {
          uri: resourceUri,
          mimeType: RESOURCE_MIME_TYPE,
          text: readFileSync(
            new URL("../dist/embedded.html", import.meta.url),
            "utf8",
          ),
        },
      ],
    }),
  );
  server.registerTool(
    "read_graph",
    {
      description: "Read new graph events for the active viewer.",
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { visibility: ["app"] } },
      inputSchema: { session: z.uuidv4(), after: z.int().nonnegative() },
    },
    protect(async ({ session, after }, { signal }) => {
      let events = graphEvents(load(session));
      if (after > events.length) throw new PublicError("Invalid graph cursor");
      if (after === events.length && !events.at(-1).archive) {
        await waitForWrite(key(session), signal);
        signal.throwIfAborted();
        events = graphEvents(load(session));
      }
      return {
        content: [],
        structuredContent: {
          cursor: events.length,
          events: events.slice(after),
        },
      };
    }),
  );
  function tool(name, description, inputSchema, handle) {
    registerAppTool(
      server,
      name,
      { description, inputSchema, _meta: { ui: { resourceUri } } },
      protect(async (args) => {
        const result = await handle(args);
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
        };
      }),
    );
  }
  return {
    enabled,
    tool,
    notify(id, event) {
      if (
        ![
          "advance",
          "set_thread",
          "record_search",
          "record_passage",
          "link_citation",
          "write_report",
        ].includes(event.action)
      )
        return;
      for (const wake of pending.get(key(id)) ?? []) wake();
    },
  };
}
