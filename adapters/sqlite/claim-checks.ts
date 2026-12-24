import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { PublishedCheck } from "../../domain/events.ts";
import { address } from "../research/documents.ts";

const review = z.object({
  "@type": z.union([z.string(), z.array(z.string())]),
  claimReviewed: z.string().trim().min(1),
  url: z.string(),
  author: z.object({ name: z.string().optional() }).optional(),
  datePublished: z.string().optional(),
});

function* reviews(value: unknown): Generator<PublishedCheck> {
  if (Array.isArray(value)) {
    for (const item of value) yield* reviews(item);
    return;
  }
  if (!value || typeof value !== "object") return;
  const parsed = review.safeParse(value);
  if (parsed.success) {
    const row = parsed.data;
    if (
      [row["@type"]]
        .flat()
        .some((type) => type.split("/").at(-1) === "ClaimReview")
    ) {
      let url;
      try {
        url = address(row.url);
      } catch {
        return;
      }
      yield {
        claim: row.claimReviewed,
        url,
        publisher: row.author?.name,
        date: row.datePublished,
      };
    }
  }
  for (const key of ["@graph", "dataFeedElement", "item"]) {
    if (key in value) yield* reviews((value as Record<string, unknown>)[key]);
  }
}

export function importChecks(path: string, feed: unknown) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`BEGIN;
 CREATE TABLE IF NOT EXISTS reviews(claim TEXT,url TEXT,publisher TEXT,date TEXT, PRIMARY KEY(claim,url));
 CREATE VIRTUAL TABLE IF NOT EXISTS claims USING fts5(claim,content='reviews',content_rowid='rowid');`);
    const save = db.prepare(
      "INSERT INTO reviews VALUES(?,?,?,?) ON CONFLICT(claim,url) DO UPDATE SET publisher=coalesce(excluded.publisher,publisher), date=coalesce(excluded.date,date)",
    );
    let count = 0;
    for (const row of reviews(feed)) {
      save.run(row.claim, row.url, row.publisher ?? null, row.date ?? null);
      count++;
    }
    if (!count) throw Error("No usable ClaimReview records");
    db.exec("INSERT INTO claims(claims) VALUES('rebuild'); COMMIT");
    return count;
  } finally {
    db.close();
  }
}

export function findChecks(path: string, query: string): PublishedCheck[] {
  const words = query.match(/[\p{L}\p{N}\p{M}]+/gu);
  if (!words) return [];
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const rows = db
      .prepare(
        `SELECT r.* FROM claims JOIN reviews r ON claims.rowid=r.rowid
 WHERE claims MATCH ? ORDER BY rank,r.url,r.claim`,
      )
      .all(words.map((word) => '"' + word + '"').join(" "));
    return rows.map(({ claim, url, publisher, date }) => ({
      claim: String(claim),
      url: String(url),
      ...((publisher && { publisher: String(publisher) }) || {}),
      ...((date && { date: String(date) }) || {}),
    }));
  } finally {
    db.close();
  }
}

export function publishedCheckCount(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const result = db.prepare("SELECT count(*) AS total FROM claims").get();
    return Number(result!.total);
  } finally {
    db.close();
  }
}
