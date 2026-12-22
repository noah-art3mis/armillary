import { marked } from "marked";
import { sourceLink } from "./events.js";

// Some model responses put a numbered list inside one paragraph.
function lists(text) {
  return text.replace(
    /: *\(1\) +([^\n]+?)[ \t]+\(2\) +([^\n]+)/g,
    (_, first, rest) =>
      ":\n\n1. " +
      first +
      "\n2. " +
      rest.replace(/[ \t]+\((\d+)\) +/g, "\n$1. "),
  );
}

const tags = new Map(
  Object.entries({
    heading: "h5",
    paragraph: "p",
    strong: "strong",
    em: "em",
    del: "del",
    codespan: "code",
    code: "pre",
    blockquote: "blockquote",
    list_item: "li",
    br: "br",
    link: "a",
  }),
);

// Untrusted Markdown is never inserted as HTML. Images stay inert.
function render(parent, tokens) {
  for (const token of tokens) {
    if (token.type === "space") continue;
    const tag =
      token.type === "list"
        ? token.ordered
          ? "ol"
          : "ul"
        : tags.get(token.type);
    if (!tag) {
      if (token.type === "text" && token.tokens) render(parent, token.tokens);
      else parent.append(token.raw);
      continue;
    }
    const node = document.createElement(tag);
    if (tag === "a") {
      const url = sourceLink(token.href);
      if (!url) {
        parent.append(token.raw);
        continue;
      }
      node.href = url;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    }
    if (tag === "ol") node.start = token.start;
    if (token.items || token.tokens) render(node, token.items ?? token.tokens);
    else if (token.text) node.textContent = token.text;
    parent.append(node);
  }
}
export function reportBody(text) {
  const body = document.createElement("div");
  body.className = "report-body";
  render(body, marked.lexer(lists(text)));
  return body;
}
