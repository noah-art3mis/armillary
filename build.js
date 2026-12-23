import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { marked } from "marked";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
const read = (file) => readFileSync(file, "utf8");
const stylesheet = "prototype/styles.css";
const { css } = await postcss([tailwind({ optimize: true })]).process(
  read(stylesheet),
  { from: stylesheet },
);
const bundle = await build({
  entryPoints: ["prototype/app.js", "live/view.js", "live/embedded.js"],
  outdir: "dist",
  bundle: true,
  write: false,
  loader: { ".svg": "text" },
  minify: true,
});
const fonts = [
  [
    "Fraunces",
    "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal",
    "100 900",
  ],
  [
    "Fraunces",
    "@fontsource-variable/fraunces/files/fraunces-latin-wght-italic",
    "100 900",
    "italic",
  ],
  [
    "Plex",
    "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal",
    "400",
  ],
  [
    "Plex",
    "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal",
    "600",
  ],
  [
    "Mono",
    "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal",
    "400",
  ],
  [
    "Mono",
    "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal",
    "600",
  ],
]
  .map(
    ([family, file, weight, style = "normal"]) =>
      "@font-face{font-family:" +
      family +
      ";font-weight:" +
      weight +
      ";font-style:" +
      style +
      ";src:url(data:font/woff2;base64," +
      readFileSync("node_modules/" + file + ".woff2").toString("base64") +
      ') format("woff2")}',
  )
  .join("");
const licenses =
  "franc-min\n" +
  read("licenses/franc-min.txt") +
  "\n" +
  ["n-gram", "trigram-utils", "collapse-white-space"]
    .map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/license"))
    .join("\n") +
  "\n" +
  [
    "@fontsource-variable/fraunces",
    "@fontsource/ibm-plex-mono",
    "@fontsource/ibm-plex-sans",
    "zod",
    "d3-ease",
    "d3-force",
    "d3-timer",
    "d3-dispatch",
    "d3-quadtree",
  ]
    .map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/LICENSE"))
    .join("\n");
const page = (name, style = "") =>
  read("prototype/index.html")
    .replace(
      "ICON_DATA",
      Buffer.from(
        read("prototype/assets/horizon.svg").replace(
          "<path",
          '<rect width="96" height="96" rx="16" fill="#080a0f"/><path',
        ),
      ).toString("base64"),
    )
    .replace("<!-- Methodology -->", () =>
      marked.parse(read("docs/methodology.md"), { async: false }),
    )
    .replace("/* STYLE */", () => fonts + css + style)
    .replace(
      "/* SCRIPT */",
      () =>
        bundle.outputFiles.find((f) => f.path.endsWith("/" + name + ".js"))
          .text,
    ) +
  "\n<!--\n" +
  licenses +
  "\n-->";
mkdirSync("dist", { recursive: true });
const html = page("app", read("live/view.css"));
writeFileSync("dist/index.html", html);
const live = page("view", read("live/view.css"));
writeFileSync("dist/live.html", live);
writeFileSync(
  "dist/embedded.html",
  page("embedded", read("live/view.css"))
    .replace("<body>", "<body data-embedded>")
    .replace(/\sautofocus\b/, "") +
    "\n<!--\n" +
    read("node_modules/@modelcontextprotocol/ext-apps/LICENSE") +
    "\n-->",
);
writeFileSync(
  "dist/replay.html",
  live
    .replace("<body>", "<body data-offline>")
    .replace(
      /<script>([\s\S]*?)<\/script>/,
      (_, js) =>
        '<script src="data:text/javascript;base64,' +
        Buffer.from(js).toString("base64") +
        '"></script>',
    ),
);
if (process.argv.includes("--serve")) {
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(html);
  });
  server.listen(0, "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + server.address().port),
  );
}
