import { readFileSync } from "node:fs";
import { marked } from "marked";
import { parseFragment } from "parse5";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const read = (file) => readFileSync(file, "utf8");
const stylesheet = "prototype/styles.css";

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

const iconData = Buffer.from(
  read("prototype/assets/horizon.svg").replace(
    "<path",
    '<rect width="96" height="96" rx="16" fill="#080a0f"/><path',
  ),
).toString("base64");

export async function sharedStyles() {
  const { css } = await postcss([tailwind({ optimize: true })]).process(
    read(stylesheet),
    { from: stylesheet },
  );
  return fonts + css + read("replay/view.css");
}

export function pageShell(fragmentFile, slots) {
  // Source templates use their IDs as slot names. Omitted fragments are empty.
  const source = read(fragmentFile);
  const fragments = parseFragment(source, { sourceCodeLocationInfo: true });
  const values = {
    ...Object.fromEntries(
      fragments.childNodes
        .filter((node) => node.tagName === "template")
        .map(({ attrs, sourceCodeLocation: { startTag, endTag } }) => [
          attrs.find(({ name }) => name === "id").value,
          source
            .slice(startTag.endOffset, endTag.startOffset)
            .replace(/^\n/, ""),
        ]),
    ),
    "icon-data": iconData,
    methodology: marked.parse(read("docs/methodology.md"), { async: false }),
    ...slots,
  };
  const html = read("shell/index.html").replace(
    /^[ \t]*\{\{([a-z-]+)\}\}\n|\{\{([a-z-]+)\}\}/gm,
    (_, block, inline) => values[block ?? inline] ?? "",
  );
  return html + "\n<!--\n" + licenses + "\n-->";
}
