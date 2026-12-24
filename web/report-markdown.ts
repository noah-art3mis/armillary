import { marked, type Token, type Tokens } from "marked";
import { sourceLink } from "../projections/graph.ts";

// Some model responses put a numbered list inside one paragraph.
function lists(text: string) {
  return text.replace(
    /: *\(1\) +([^\n]+?)[ \t]+\(2\) +([^\n]+)/g,
    (_, first: string, rest: string) =>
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

type Cell = Pick<Tokens.TableCell, "text" | "tokens">;
function table({ header, rows }: { header: Cell[]; rows: Cell[][] }) {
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
function render(parent: HTMLElement, tokens: Token[]) {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === "table") {
      parent.append(table(token as Tokens.Table));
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
    if (node instanceof HTMLAnchorElement && "href" in token) {
      const url = sourceLink(token.href);
      if (!url) {
        parent.append(token.raw);
        continue;
      }
      node.href = url;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    }
    if (node instanceof HTMLOListElement && "start" in token)
      node.start = Number(token.start);
    if (token.type === "list") render(node, token.items);
    else if ("tokens" in token && token.tokens) render(node, token.tokens);
    else if ("text" in token && token.text) node.textContent = token.text;
    parent.append(node);
  }
}
// Only promote a complete dated list in plain prose. Keep the shared citations
// together and preserve alternative readings without doing arithmetic.
function datedSeries(paragraph: HTMLParagraphElement) {
  if (paragraph.children.length) return;
  const text = paragraph.textContent;
  const start =
    /(?:^|(?<=[.!?] ))([^.!?[\]"\n]+?) (?:give|show|list|report|record) (?=[\d])/iu.exec(
      text,
    );
  // Leave qualified, negated and unattributed comparisons in their original prose.
  if (
    !start ||
    !/\b(?:reports|records|figures|statistics|accounts|logs|data)$/iu.test(
      start[1],
    ) ||
    /\b(?:no|not|never|neither|nor|without|if|unless|disputed|unverified)\b/iu.test(
      start[1],
    )
  )
    return;
  const row =
    /([\d,]+(?:\.\d+)?(?:\/[\d,]+(?:\.\d+)?)?)(?: ([\p{L} ]+?))? (?:at|on|as of) (\d\d? [A-Za-z]+ \d{4})/uy;
  const separator = /(?:, (?:and )?| and )/y;
  const rows = [];
  let cursor = start.index + start[0].length,
    measure;
  while (true) {
    row.lastIndex = cursor;
    const match = row.exec(text);
    if (!match || (match[2] && measure && match[2] !== measure)) return;
    measure ??= match[2];
    rows.push([match[3], match[1]]);
    cursor = row.lastIndex;
    separator.lastIndex = cursor;
    if (!separator.test(text)) break;
    cursor = separator.lastIndex;
  }
  const end = /^ (\[[\w-]+(?:,\s*[\w-]+)*\])(?:\.|, and )/.exec(
    text.slice(cursor),
  );
  if (!measure || rows.length < 2 || !end) return;
  const cell = (text: string): Cell => ({
    text,
    tokens: [{ type: "text", raw: text, text }],
  });
  const series = table({
    header: ["Date", measure].map(cell),
    rows: rows.map((pair) => pair.map(cell)),
  });
  series.className = "dated-series";
  series.createCaption().textContent = start[1] + " " + end[1];
  const tail = text.slice(cursor + end[0].length).trimStart();
  paragraph.textContent = text.slice(0, start.index).trimEnd();
  paragraph.after(series);
  if (!paragraph.textContent) paragraph.remove();
  if (tail) {
    const rest = document.createElement("p");
    rest.textContent = tail.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
    series.after(rest);
  }
}
export function reportBody(text: string) {
  const body = markdownBody(lists(text));
  for (const paragraph of body.querySelectorAll<HTMLParagraphElement>(
    ":scope > p",
  ))
    datedSeries(paragraph);
  return body;
}
export function markdownBody(text: string) {
  const body = document.createElement("div");
  body.className = "report-body";
  render(body, marked.lexer(text));
  return body;
}

// A clipped excerpt can start halfway through a row. Recover the source
// header and use only whole rows inside the existing context window.
type Context = { before: string; after: string };
export function tableExcerpt(
  text: string,
  quote: string,
  { before, after }: Context,
) {
  if (!quote.includes("|") || quote.includes("\n")) return null;
  const at = text.indexOf(quote);
  const lines = text.slice(0, at).split("\n");
  const prefix = lines.pop()!;
  const suffix = text.slice(at + quote.length).split("\n", 1)[0];
  if (!/^\s*\|?\s*$/.test(prefix) || !/^\s*\|?\s*$/.test(suffix)) return null;
  const start = lines.findLastIndex((line) => !line.includes("|")) + 1;
  if (lines.length < start + 2) return null;
  const header = lines.slice(start, start + 2);
  const prior = lines.slice(
    Math.max(start + 2, lines.length - before.split("\n").length + 2),
  );
  const next = [];
  for (const line of after.split("\n").slice(1)) {
    if (!line.includes("|") || line.endsWith("…")) break;
    next.push(line);
  }
  const rows = [...prior, prefix + quote + suffix, ...next];
  const [parsed] = marked.lexer([...header, ...rows].join("\n"));
  const token = parsed as Tokens.Table;
  if (token?.type !== "table" || token.rows.length !== rows.length) return null;
  // GFM silently drops excess cells. Preserve the literal passage if any
  // source row would lose a value, including a qualifier in the last cell.
  for (const [i, line] of rows.entries()) {
    const values = line
      .trim()
      .replace(/^\||(?<!\\)\|$/g, "")
      .split(/(?<!\\)\|/);
    if (
      values.length !== token.header.length ||
      values.some(
        (value, j) =>
          value.trim().replaceAll("\\|", "|") !== token.rows[i][j].text,
      )
    )
      return null;
  }
  const columns = token.header
    .map((_, i) => i)
    .filter(
      (i) => token.header[i].text || token.rows.some((row) => row[i].text),
    );
  const cells = (row: Cell[]) => columns.map((i) => row[i]);
  return {
    header: cells(token.header),
    rows: token.rows.map(cells),
    selected: prior.length,
  };
}

export function passageTable(text: string, quote: string, parts: Context) {
  const excerpt = tableExcerpt(text, quote, parts);
  if (!excerpt) return null;
  const grid = table(excerpt);
  for (const cell of grid.tBodies[0].rows[excerpt.selected].cells) {
    const mark = document.createElement("mark");
    mark.append(...cell.childNodes);
    cell.append(mark);
  }
  const body = document.createElement("div");
  body.className = "report-body passage-table";
  body.append(grid);
  return body;
}
