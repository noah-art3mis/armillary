import { PublicError } from "../../domain/rejection.ts";
import { z } from "zod";
const iso = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

export function publication(value, endPublishedDate) {
  if (!endPublishedDate) return {};
  const clean =
    typeof value === "string"
      ? value.trim().replace(/^(\d{4}-\d\d-\d\d) /, "$1T")
      : "";
  if (!iso.safeParse(clean).success || !Number.isFinite(Date.parse(clean)))
    return { dateWarning: "Publication date unavailable." };
  return { publishedDate: clean };
}

export function tooLate({ publishedDate }, cutoff) {
  return !!publishedDate && Date.parse(publishedDate) >= Date.parse(cutoff);
}

export function verifyPublication(info, cutoff) {
  if (tooLate(info, cutoff))
    throw new PublicError("This source was published at or after the cutoff.");
  return info;
}

// Read publisher metadata during the existing HTML traversal. Ignore unrelated
// timestamps in body text, article links and nested structured data.
export function publicationMetadata(cutoff, pageUrl) {
  let info = publication(null, cutoff);
  function consider(raw) {
    const candidate = publication(raw, cutoff);
    if (
      candidate.publishedDate &&
      (!info.publishedDate ||
        Date.parse(candidate.publishedDate) > Date.parse(info.publishedDate))
    )
      info = candidate;
  }
  function considerPage(item) {
    if (!item?.datePublished) return;
    const types = [item["@type"]].flat();
    if (
      !types.some(
        (type) =>
          typeof type === "string" &&
          /(?:Article|WebPage|BlogPosting|Report|ClaimReview)$/.test(type),
      )
    )
      return;
    const url = item.url ?? item.mainEntityOfPage?.["@id"] ?? item["@id"];
    if (typeof url === "string") {
      const target = URL.parse(url, pageUrl);
      const page = new URL(pageUrl);
      if (
        target &&
        (target.hostname !== page.hostname ||
          target.pathname.replace(/\/$/, "") !==
            page.pathname.replace(/\/$/, ""))
      )
        return;
    }
    consider(item.datePublished);
  }
  function visit(node) {
    if (node.tagName !== "meta" && node.tagName !== "script") return;
    const attr = (name) => node.attrs.find((a) => a.name === name)?.value;
    if (node.tagName === "meta") {
      const key = attr("property") ?? attr("name") ?? attr("itemprop");
      if (
        ["article:published_time", "datepublished"].includes(key?.toLowerCase())
      )
        consider(attr("content"));
    } else if (attr("type") === "application/ld+json") {
      let data;
      try {
        data = JSON.parse(node.childNodes.map((n) => n.value).join(""));
      } catch {
        return;
      }
      for (const item of [data].flat()) {
        considerPage(item);
        if (Array.isArray(item?.["@graph"]))
          for (const entry of item["@graph"]) considerPage(entry);
      }
    }
  }
  return { visit, check: () => verifyPublication(info, cutoff) };
}
