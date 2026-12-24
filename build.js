import { tagline } from "./ui/identity.ts";
import { build } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwind from "@tailwindcss/vite";
import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { createServer } from "node:http";
import { marked } from "marked";
const read = (file) => readFileSync(file, "utf8");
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
// Vite collects notices for imported modules. Embedded fonts, data and the
// separately distributed franc-min license are outside its module graph.
const embedded = [
  read("licenses/franc-min.txt"),
  ...[
    "@fontsource-variable/fraunces",
    "@fontsource/ibm-plex-mono",
    "@fontsource/ibm-plex-sans",
  ].map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/LICENSE")),
].join("\n");
const template = read("ui/index.html")
  .replaceAll("ARMILLARY_TAGLINE", tagline)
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
  );
async function bundle(target) {
  const output = await build({
    configFile: false,
    plugins: [svelte({ configFile: false }), tailwind()],
    build: {
      write: false,
      license: true,
      lib: { entry: target + "/main.ts", name: "Armillary", formats: ["iife"] },
    },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  const files = [output].flat().flatMap((result) => result.output);
  const js = files.find((file) => file.type === "chunk").code;
  const css =
    fonts + files.find((file) => file.fileName.endsWith(".css")).source;
  const notices = files.find(
    (file) => file.fileName === ".vite/license.md",
  ).source;
  return { css, js, licenses: embedded + "\n" + notices };
}
async function offline(target, file) {
  const { css, js, licenses } = await bundle(target);
  const html =
    template
      .replace("<!-- HEAD -->", () => "<style>" + css + "</style>")
      .replace("<body>", target === "replay" ? "<body data-offline>" : "<body>")
      .replace(
        "<!-- ENTRY -->",
        () =>
          '<script src="data:text/javascript;base64,' +
          Buffer.from(js).toString("base64") +
          '"></script>',
      ) +
    "\n<!--\n" +
    licenses.replaceAll("-->", "-- >") +
    "\n-->";
  writeFileSync("dist/" + file, html);
  return html;
}
async function live() {
  const out = "dist/local/";
  mkdirSync(out, { recursive: true });
  const { css, js, licenses } = await bundle("web");
  for (const file of ["share.png", "touch.png"])
    copyFileSync("prototype/assets/" + file, out + file);
  const html = template
    .replace(
      "<!-- HEAD -->",
      `<link rel="apple-touch-icon" href="/touch.png">
    <meta property="og:url" content="SHARE_ORIGIN/">
    <meta property="og:image" content="SHARE_ORIGIN/share.png">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="stylesheet" href="./app.css">`,
    )
    .replace("<!-- ENTRY -->", '<script defer src="./app.js"></script>');
  const notices = ["NOTICE"]
    .map((file) => read("node_modules/@paper-design/shaders/" + file))
    .concat(
      ["d3-celestial", "hyg-stars", "shadcn"].map((file) =>
        read("licenses/" + file + ".txt"),
      ),
    );
  writeFileSync(out + "index.html", html);
  writeFileSync(out + "app.css", css);
  writeFileSync(
    out + "app.js",
    "/*!\n" +
      [licenses, ...notices].join("\n").replaceAll("*/", "* /") +
      "*/\n" +
      js,
  );
}
mkdirSync("dist", { recursive: true });
if (process.argv.includes("--live")) await live();
else {
  const html = await offline("prototype", "index.html");
  await offline("replay", "replay.html");
  if (process.argv.includes("--serve")) {
    const server = createServer((req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
    });
    server.listen(0, "127.0.0.1", () =>
      console.log("http://127.0.0.1:" + server.address().port),
    );
  }
}
