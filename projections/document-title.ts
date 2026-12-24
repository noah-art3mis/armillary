export function annualReportTitle(cover?: string) {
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
