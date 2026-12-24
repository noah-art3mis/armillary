import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { pageShell, sharedStyles } from "../shell/build.js";

const read = (path) => readFileSync(path, "utf8");
const html = pageShell("web/index.html", {
  head: `    <link rel="apple-touch-icon" href="/touch.png">
    <meta property="og:url" content="SHARE_ORIGIN/">
    <meta property="og:image" content="SHARE_ORIGIN/share.png">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="stylesheet" href="./app.css">
    <script defer src="./app.js"></script>
`,
  "citation-role": "group",
  "layout-class": ' class="quiet"',
});
const style = "\n      " + (await sharedStyles()) + "\n    ";
const out = "dist/local";
mkdirSync(out, { recursive: true });
for (const file of ["share.png", "touch.png"])
  writeFileSync(out + "/" + file, readFileSync("prototype/assets/" + file));
writeFileSync(
  out + "/index.html",
  html + "\n<!--\n" + read("licenses/shadcn.txt") + "\n-->",
);
writeFileSync(
  out + "/app.css",
  [
    style,
    [
      "base",
      "landing",
      "case-header",
      "conversation",
      "inspector",
      "case-layout",
      "popovers",
      "graph",
      "settings",
      "graph-controls",
      "star-guide",
    ]
      .map((name) => read("web/styles/" + name + ".css"))
      .join(""),
    ...["journal", "media", "controls", "models", "tokens", "panels"].map(
      (name) => read("web/" + name + ".css"),
    ),
  ].join("\n"),
);
await build({
  entryPoints: ["web/app.js"],
  bundle: true,
  banner: {
    js:
      "/*!\n" +
      ["NOTICE", "LICENSE"]
        .map((file) => read("node_modules/@paper-design/shaders/" + file))
        .join("\n") +
      "\n" +
      read("licenses/d3-celestial.txt") +
      read("licenses/hyg-stars.txt") +
      "*/",
  },
  outdir: out,
  loader: { ".svg": "text" },
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
