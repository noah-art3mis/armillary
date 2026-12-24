import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { pageShell, sharedStyles } from "./shell/build.js";

const bundle = await build({
  entryPoints: ["prototype/app.js", "replay/view.js"],
  outdir: "dist",
  bundle: true,
  write: false,
  loader: { ".svg": "text" },
  minify: true,
});
const head =
  "    <style>\n      " + (await sharedStyles()) + "\n    </style>\n";
const app = bundle.outputFiles.find((file) => file.path.endsWith("/app.js"));
const view = bundle.outputFiles.find((file) => file.path.endsWith("/view.js"));
const html = pageShell("prototype/index.html", {
  head,
  "citation-role": "tooltip",
  script: "    <script>\n      " + app.text + "\n    </script>\n",
});
const replay = pageShell("prototype/index.html", {
  head,
  "body-attributes": " data-offline",
  "citation-role": "tooltip",
  script:
    '    <script src="data:text/javascript;base64,' +
    Buffer.from("\n      " + view.text + "\n    ").toString("base64") +
    '"></script>\n',
});
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
writeFileSync("dist/replay.html", replay);

if (process.argv.includes("--serve")) {
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(html);
  });
  server.listen(0, "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + server.address().port),
  );
}
