import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { parse, parseFragment, serialize } from "parse5";
const read = (path) => readFileSync(path, "utf8");
const viewer = read("dist/index.html");
const page = parse(viewer);
const parts = parseFragment(read("web/index.html"));
function lookup(root, selector) {
  if (
    root.tagName === selector ||
    root.attrs?.some(
      (attr) =>
        (attr.name === "id" && "#" + attr.value === selector) ||
        (attr.name === "data-layout" && "layout:" + attr.value === selector),
    )
  )
    return root;
  for (const child of root.childNodes ?? []) {
    const found = lookup(child, selector);
    if (found) return found;
  }
}
function insert(target, id, after = false) {
  const anchor = typeof target === "string" ? lookup(page, target) : target,
    children = anchor.parentNode.childNodes;
  const nodes = lookup(parts, "#" + id).content.childNodes;
  for (const n of nodes) n.parentNode = anchor.parentNode;
  children.splice(children.indexOf(anchor) + Number(after), 0, ...nodes);
}
function remove(selector) {
  const item = lookup(page, selector);
  const siblings = item.parentNode.childNodes;
  siblings.splice(siblings.indexOf(item), 1);
}
const style = lookup(page, "style").childNodes[0].value;
for (const id of [
  "style",
  "script",
  "#start",
  "#sharing",
  "#source-dialog",
  "#custom-source",
  "#share",
])
  remove(id);
// The standalone teaching example keeps its guided trace.
const trace = lookup(page, "#trace").parentNode;
trace.parentNode.childNodes = trace.parentNode.childNodes.filter(
  (n) => n !== trace,
);
remove("layout:Radial");
for(const layout of ["Pyramid","Constellation"]) lookup(page,"layout:"+layout).attrs.push({name:"class",value:"quiet"});
insert(lookup(page, "#logo").parentNode, "motion-option", true);
insert("#notes-toggle", "branch-toggle");
insert("#more", "case-cost");
insert("#methodology", "token-page");
lookup(page, "#citation-preview").attrs.find((a) => a.name === "role").value =
  "group";
insert("#example", "landing");
insert("nav", "status-bar");
insert(lookup(page, "#open-report").parentNode, "case-title-slot", true);
remove("#download");
insert("#new-case", "files-menu", true);
insert("#appearance", "language-option");
remove("#journal-tabs");
remove("#node-index");
const logPanel = lookup(page, "#log-panel");
const log = lookup(page, "#conversation");
log.parentNode = logPanel.parentNode;
const siblings = log.parentNode.childNodes;
siblings[siblings.indexOf(logPanel)] = log;
insert("#notes-title", "log-options", true);
insert("#conversation", "composer", true);
insert("#connections", "inspect", true);
const sheet = lookup(page, "#report-title").parentNode;
const title = lookup(page, "#report-title");
title.childNodes = [];
const actions = sheet.childNodes.find((n) =>
  n.attrs?.some((a) => a.value === "report-actions"),
);
sheet.childNodes.splice(
  sheet.childNodes.indexOf(title) + 1,
  sheet.childNodes.indexOf(actions) - sheet.childNodes.indexOf(title) - 1,
  parseFragment('<div id="report-content"></div>').childNodes[0],
);
lookup(page, "head").childNodes.push(
  ...parseFragment(
    `<link rel="apple-touch-icon" href="/touch.png">
    <meta property="og:url" content="SHARE_ORIGIN/">
    <meta property="og:image" content="SHARE_ORIGIN/share.png">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="stylesheet" href="./app.css"><script defer src="./app.js"></script>`,
  ).childNodes,
);
const out = "dist/local";
mkdirSync(out, { recursive: true });
for (const file of ["share.png", "touch.png"])
  writeFileSync(out + "/" + file, readFileSync("prototype/assets/" + file));
writeFileSync(
  out + "/index.html",
  serialize(page) + "\n<!--\n" + read("licenses/shadcn.txt") + "\n-->",
);
writeFileSync(
  out + "/app.css",
  [
    style,
    ...[
      "app",
      "journal",
      "media",
      "controls",
      "models",
      "tokens",
      "panels",
    ].map((name) => read("web/" + name + ".css")),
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
