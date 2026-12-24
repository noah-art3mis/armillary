import type { LinkedNode } from "../semantics.ts";
import { element as $ } from "../web/elements.ts";

import { investigation } from "../semantics.ts";

export function sourceGraph(
  text: string,
  images: string[],
  { date, place }: { date?: string; place?: string } = {},
) {
  if (!text.trim() && !images.length) return null;
  const data = investigation(text, "S1");
  const root: LinkedNode = data.root;
  const graph = data.graph;
  if (date) root["schema:temporalCoverage"] = date;
  if (place)
    root["schema:spatialCoverage"] = {
      "@type": "schema:Place",
      "schema:name": place,
    };
  const links = [];
  for (const token of text.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
    const url = token.replace(/[.,!?;]+$/, "");
    if (!URL.canParse(url)) continue;
    const link = new URL(url);
    if (!link.username && !link.password) links.push(link.href);
  }
  root["schema:url"] = [...new Set(links)];
  root["schema:image"] = images.map((data) => ({
    "@type": "schema:ImageObject",
    "schema:contentUrl": data,
  }));
  return graph;
}

export type SubmittedSource = {
  route: string;
  text: string;
  context: string;
  photos: { src: string; alt: string }[];
  links: string[];
  download: string;
};
