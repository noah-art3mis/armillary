import { tagline } from "./ui/identity.ts";
import { defineConfig, type UserConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwind from "@tailwindcss/vite";
import { readFileSync } from "node:fs";

import { marked } from "marked";
export const read = (file: string) => readFileSync(file, "utf8");
export const fonts = [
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
export const embedded = [
  read("licenses/franc-min.txt"),
  ...[
    "@fontsource-variable/fraunces",
    "@fontsource/ibm-plex-mono",
    "@fontsource/ibm-plex-sans",
  ].map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/LICENSE")),
].join("\n");
export const page = (html: string) =>
  html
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

export const plugins = () => [svelte({ configFile: false }), tailwind()];
export default defineConfig(async ({ mode }): Promise<UserConfig> => {
  const target =
    mode === "live" ? "web" : mode === "replay" ? "replay" : "prototype";
  return {
    cacheDir: "node_modules/.vite/" + target,
    server: { host: "127.0.0.1", cors: false },
    plugins: [
      ...plugins(),
      target === "web" &&
        (await import("./local/development.ts")).developmentApi(),
      {
        name: "armillary-client",
        apply: "serve",
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            if (req.url?.split("?")[0] === "/")
              req.url = "/ui/index.html" + req.url.slice(1);
            next();
          });
        },
        transformIndexHtml: {
          order: "pre",
          handler(html) {
            return page(html)
              .replace(
                "<body>",
                target === "replay" ? "<body data-offline>" : "<body>",
              )
              .replace("<!-- HEAD -->", () => "<style>" + fonts + "</style>")
              .replace(
                "<!-- ENTRY -->",
                '<script type="module" src="/' + target + '/main.ts"></script>',
              );
          },
        },
      },
    ],
  };
});
