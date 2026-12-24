import { build } from "vite";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { page, read, plugins, fonts, embedded } from "./vite.config.ts";
const template = page(read("ui/index.html"));
async function bundle(target: "prototype" | "web" | "replay") {
  const output = await build({
    configFile: false,
    plugins: plugins(),
    build: {
      write: false,
      license: true,
      lib: { entry: target + "/main.ts", name: "Armillary", formats: ["iife"] },
    },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  const files = (Array.isArray(output) ? output : [output]).flatMap(
    (result) => {
      if (!("output" in result)) throw new Error("Unexpected watch mode");
      return result.output;
    },
  );
  const chunk = files.find((file) => file.type === "chunk");
  if (!chunk) throw new Error("Missing entry module for " + target);
  const js = chunk.code;
  function asset(suffix: string) {
    const file = files.find((file) => file.fileName.endsWith(suffix));
    if (file?.type !== "asset")
      throw new Error("Missing " + suffix + " for " + target);
    return Buffer.from(file.source).toString("utf8");
  }
  const css = fonts + asset(".css");
  const notices = asset(".vite/license.md");
  return { css, js, licenses: embedded + "\n" + notices };
}
async function offline(target: "prototype" | "replay", file: string) {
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
  await offline("prototype", "index.html");
  await offline("replay", "replay.html");
}
