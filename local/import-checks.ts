import { readFile } from "node:fs/promises";
import { googleChecks } from "../adapters/google-checks.ts";
import { importChecks } from "../adapters/sqlite/claim-checks.ts";

const [path, mode, source] = process.argv.slice(2);
if (!path || !source || !["--file", "--google"].includes(mode))
  throw Error(
    "node local/import-checks.ts INDEX.sqlite (--file FEED.json | --google 'public query')",
  );
const feed =
  mode === "--file"
    ? JSON.parse(await readFile(source, "utf8"))
    : await googleChecks(source, process.env.GOOGLE_FACT_CHECK_API_KEY ?? "");
console.log({ processed: importChecks(path, feed) });
