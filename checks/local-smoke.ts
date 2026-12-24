import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scenarioFile, scenarios } from "../web/browser/run.ts";
import { serve } from "../local/http.ts";
import { browserSession } from "./browser-session.ts";

const dir = await mkdtemp(join(tmpdir(), "armillary-local-"));
const server = await serve({ dir, env: {} });
const { origin } = server;
try {
  const created = await fetch(origin + "/api/cases", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ provider: "airport" }),
  });
  if (!created.ok) throw Error(await created.text());
  const { id, start }: { id: string; start?: string } = await created.json();
  const stream = await fetch(
    origin + "/api/cases/" + id + "/events" + (start ? "?start=" + start : ""),
  );
  if (!stream.ok) throw Error(await stream.text());
  await stream.text();
  const airport = origin + "/#case=" + id;
  for (const [name, url, expected] of [
    ["controls", airport, "Controls passed"],
    ["pulse", airport, "Pulse passed"],
    ["workbench", airport, "Workbench passed"],
    ["follow", origin, "passed"],
    ["projections", origin, "Evidence and knowledge passed"],
  ]) {
    await browserSession(
      dir,
      url,
      name,
      "web/" + name + ".browser.ts",
      expected,
    );
  }
  await browserSession(dir, origin, "camera", "checks/camera.ts");
  for (const name of scenarios) {
    await browserSession(dir, origin, name, scenarioFile(name));
  }
} finally {
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
