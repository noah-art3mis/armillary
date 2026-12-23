import { execFile } from "node:child_process";
import { get } from "node:https";
import { lookup } from "node:dns";
import { tmpdir } from "node:os";
import { isIP } from "node:net";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import ip from "ipaddr.js";

const limit = 20 * 1024 * 1024;
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function publicAddress(address) {
  return ip.process(address).range() === "unicast";
}
export class BlockedDocument extends Error {}
export function address(value) {
  const target = new URL(value);
  const host = target.hostname.replace(/^\[|\]$/g, "");
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.port ||
    /(^|\.)localhost\.?$/i.test(host) ||
    (isIP(host) && !publicAddress(host))
  )
    throw new BlockedDocument("Use a public HTTPS document");
  target.hash = "";
  return target.href;
}
// Check the address used by the socket itself. Never follow a redirect implicitly.
function fetchPage(url, signal) {
  return new Promise((resolve, reject) => {
    const request = get(
      url,
      {
        agent: false,
        signal,
        headers: { "accept-encoding": "identity" },
        lookup: (host, opts, done) =>
          lookup(host, { all: true }, (error, results) => {
            if (error) return done(error);
            const allowed = results.filter((r) => publicAddress(r.address));
            if (!allowed.length)
              return done(new BlockedDocument("Use a public HTTPS document"));
            if (opts.all) return done(null, allowed);
            done(null, allowed[0].address, allowed[0].family);
          }),
      },
      (response) => {
        const { statusCode, headers } = response;
        if (
          [301, 302, 303, 307, 308].includes(statusCode) &&
          headers.location
        ) {
          response.destroy();
          resolve({ redirect: headers.location });
          return;
        }
        if (statusCode !== 200) {
          response.destroy();
          reject(Error("HTTP " + statusCode));
          return;
        }
        const chunks = [];
        let size = 0;
        response.on("error", reject);
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > limit) {
            response.destroy(Error("Document exceeds 20 MiB"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () =>
          resolve({
            mime:
              headers["content-type"]?.split(";")[0] ??
              "application/octet-stream",
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    request.on("error", reject);
  });
}
const clean = (s) => s.replace(/\s+/gu, " ").trim();
export function annualReportTitle(cover) {
  if (!cover) return;
  const heading = cover.replace(/^[A-Z]\.\d+\s+/u, "");
  const period = String.raw`\d{4}(?:[\/–-]\d{2,4})?`;
  return new RegExp(
    "^[\\p{L} .’'&-]+? (?:" +
      period +
      " annual report|annual report " +
      period +
      ")\\b",
    "iu",
  ).exec(heading)?.[0];
}
function pdfContent(html) {
  const root = parse(html).childNodes.find((n) => n.tagName === "html");
  function read(section, tag) {
    const parent = root.childNodes.find((n) => n.tagName === section);
    return (
      parent?.childNodes
        .find((n) => n.tagName === tag)
        ?.childNodes.map((n) => n.value)
        .join("") ?? ""
    );
  }
  const text = read("body", "pre");
  const metadata = clean(read("head", "title"));
  const heading = text
    .split(/\r?\n|\f/)
    .map(clean)
    .find((s) => /\p{L}/u.test(s) && !/^https?:\/\//i.test(s));
  const title =
    metadata &&
    !/^(untitled|document\d*|microsoft word\b.*|https?:\/\/.*|.*\.(?:pdf|docx?))$/i.test(
      metadata,
    )
      ? metadata
      : heading;
  const pages = text.replace(/\f$/, "").split("\f").map(clean);
  return {
    title: annualReportTitle(pages[0]) ?? title,
    text: clean(text) || null,
    pages,
    links: [],
  };
}
export async function extract(
  body,
  mime,
  url,
  { skipNavigation = false, inspectElement, signal } = {},
) {
  if (mime === "application/pdf") {
    const output = await new Promise((resolve) => {
      const child = execFile(
        "pdftotext",
        ["-htmlmeta", "-", "-"],
        {
          env: {
            PATH: process.env.PATH,
            ...(process.platform === "win32"
              ? { SystemRoot: process.env.SystemRoot }
              : {}),
          },
          cwd: tmpdir(),
          encoding: "utf8",
          timeout: 30000,
          maxBuffer: limit,
          signal,
        },
        (err, text) => resolve(err ? null : text),
      );
      child.stdin.on("error", () => resolve(null));
      child.stdin.end(body);
    });
    return output !== null
      ? pdfContent(output)
      : { text: null, pages: [], links: [] };
  }
  const links = new Map();
  if (mime === "text/plain") return { text: body.toString(), links: [] };
  if (mime !== "text/html") return { text: null, links: [] };
  let title,
    hasBodyText = false,
    base = url;
  function visit(node) {
    if (node.nodeName === "#text") return node.value;
    inspectElement?.(node);
    if (
      ["script", "style", "noscript", "template", "svg"].includes(node.tagName)
    )
      return "";
    if (
      skipNavigation &&
      (node.tagName === "nav" ||
        node.attrs?.some(
          (a) => a.name === "role" && a.value.toLowerCase() === "navigation",
        ))
    )
      return " ";
    const href = node.attrs?.find((a) => a.name === "href")?.value;
    if (node.tagName === "base" && href)
      try {
        base = new URL(href, url).href;
      } catch {}
    const value = (node.childNodes ?? []).map(visit).join("");
    if (node.tagName === "title") title = clean(value);
    if (node.tagName === "body") hasBodyText = /\S/u.test(value);
    if (node.tagName === "a" && href) {
      try {
        const target = address(new URL(href, base));
        if (target !== url)
          links.set(target, { url: target, label: clean(value) });
      } catch {}
    }
    return [
      "p",
      "li",
      "div",
      "section",
      "article",
      "br",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "address",
      "aside",
      "blockquote",
      "caption",
      "dd",
      "details",
      "dialog",
      "dl",
      "dt",
      "fieldset",
      "figcaption",
      "figure",
      "footer",
      "form",
      "header",
      "hgroup",
      "hr",
      "legend",
      "main",
      "menu",
      "nav",
      "ol",
      "pre",
      "summary",
      "table",
      "th",
      "tr",
      "ul",
      "td",
      "title",
    ].includes(node.tagName)
      ? " " + value + " "
      : value;
  }
  const tree = parse(body.toString());
  let text = clean(visit(tree));
  if (skipNavigation && !hasBodyText) {
    skipNavigation = false;
    text = clean(visit(tree));
  }
  return { title, text, links: [...links.values()] };
}
export async function retrieve(value, download = fetchPage, cancel) {
  const url = address(value);
  const deadline = AbortSignal.timeout(30000),
    signal = cancel ? AbortSignal.any([cancel, deadline]) : deadline,
    seen = new Set();
  let finalUrl = url,
    response;
  for (;;) {
    signal.throwIfAborted();
    if (seen.has(finalUrl)) throw Error("Redirect loop");
    seen.add(finalUrl);
    response = await download(finalUrl, signal);
    signal.throwIfAborted();
    if (!response.redirect) break;
    finalUrl = address(new URL(response.redirect, finalUrl));
  }
  const { mime, body } = response;
  if (body.length > limit) throw Error("Document exceeds 20 MiB");

  return { mime, body, finalUrl };
}
export function documents(dir, download = fetchPage) {
  const folder = join(dir, "documents");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = (url) => join(folder, digest(url) + ".json");
  function saved(url) {
    const file = path(url);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8"));
  }
  async function read(value) {
    const url = address(value);
    const prior = saved(url);
    if (prior) return prior;
    const { mime, body, finalUrl } = await retrieve(url, download);
    const sha256 = digest(body),
      file = "documents/" + sha256 + ".bin";
    const result = {
      url,
      at: new Date().toISOString(),
      file,
      sha256,
      mime,
      finalUrl,
      ...(await extract(body, mime, finalUrl)),
    };
    writeFileSync(join(dir, file), body, { mode: 0o600 });
    writeFileSync(path(url), JSON.stringify(result), { mode: 0o600 });
    return result;
  }
  return {
    read,
    async follow(from, to) {
      const parent = address(from),
        url = address(to);
      if (!saved(parent)?.links.some((l) => l.url === url))
        throw Error("Select a link from the saved parent document");
      return { ...(await read(url)), parent };
    },
    match(value, quote) {
      if (!value.startsWith("https://")) return null;
      let url;
      try {
        url = address(value);
      } catch {
        return null;
      }
      const page = saved(url);
      return page?.text ? clean(page.text).includes(clean(quote)) : null;
    },
  };
}
