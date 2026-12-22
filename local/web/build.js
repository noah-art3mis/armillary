// Reuse the built viewer's embedded fonts, Tailwind output and licenses.
import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync(path, "utf8");
const viewer = read("dist/live.html");
const style = viewer.match(/<style>([\s\S]+?)<\/style>/)[1];
const out = "dist/local";
mkdirSync(out, { recursive: true });
writeFileSync(
  out + "/index.html",
  read("local/web/index.html") + viewer.slice(viewer.lastIndexOf("<!--")),
);
writeFileSync(out + "/app.css", style + "\n" + read("local/web/app.css"));
await build({
  entryPoints: ["local/web/app.js"],
  bundle: true,
  outdir: out,
  loader: { ".svg": "text" },
  minify: true,
});
