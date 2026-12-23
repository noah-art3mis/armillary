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

function table({ header, rows }) {
  const node = document.createElement("table");
  // Two-column infoboxes put the title and introductory text in the first cell.
  const infobox = header.length === 2 && header[0].text && !header[1].text;
  if (infobox) render(node.createCaption(), header[0].tokens);
  else {
    const row = node.createTHead().insertRow();
    for (const cell of header) {
      const th = document.createElement("th");
      th.scope = "col";
      render(th, cell.tokens);
      row.append(th);
    }
  }
  const body = node.createTBody();
  for (const cells of rows) {
    const row = body.insertRow();
    if (infobox && !cells[1].text) {
      const cell = row.insertCell();
      cell.colSpan = 2;
      render(cell, cells[0].tokens);
      continue;
    }
    for (const [index, cell] of cells.entries()) {
      const td = document.createElement(infobox && index === 0 ? "th" : "td");
      if (td.tagName === "TH") td.scope = "row";
      render(td, cell.tokens);
      row.append(td);
    }
  }
  return node;
}

// Untrusted Markdown is never inserted as HTML. Images stay inert.
function render(parent, tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === "table") {
      parent.append(table(token));
      continue;
    }
    if (
      token.type === "html" &&
      token.raw === "<sup>" &&
      tokens[i + 1]?.type === "text" &&
      tokens[i + 2]?.raw === "</sup>"
    ) {
      const sup = document.createElement("sup");
      sup.textContent = tokens[i + 1].raw;
      parent.append(sup);
      i += 2;
      continue;
    }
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
  return markdownBody(lists(text));
}
export function markdownBody(text) {
  const body = document.createElement("div");
  body.className = "report-body";
  render(body, marked.lexer(text));
  return body;
}
