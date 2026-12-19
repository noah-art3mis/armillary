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
  entryPoints: ["prototype/app.js"],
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
const licenses = [
  "@fontsource-variable/fraunces",
  "@fontsource/ibm-plex-mono",
  "@fontsource/ibm-plex-sans",
  "d3-force",
  "d3-timer",
  "d3-dispatch",
  "d3-quadtree",
]
  .map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/LICENSE"))
  .join("\n");
const html =
  read("prototype/index.html")
    .replace("<!-- Methodology -->", () =>
      marked.parse(read("docs/methodology.md"), { async: false }),
    )
    .replace("/* STYLE */", () => fonts + css)
    .replace("/* SCRIPT */", () => bundle.outputFiles[0].text) +
  "\n<!--\n" +
  licenses +
  "\n-->";
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
if (process.argv.includes("--serve")) {
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(html);
  });
  server.listen(0, "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + server.address().port),
  );
}
