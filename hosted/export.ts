import type { ServerResponse } from "node:http";
import type { createCases } from "../application/cases.ts";
import { ZipFile } from "yazl";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { archive } from "../projections/archive.ts";

// Add the next case as its predecessor is consumed. Only object keys from
// this owner's saved captures can become entries, never a submitted filename.
export async function exportLibrary(
  app: ReturnType<typeof createCases>,
  res: ServerResponse,
  check: () => void,
) {
  const zip = new ZipFile();
  zip.on("error", (error) => (zip.outputStream as Readable).destroy(error));
  const ids = app.ids().values();
  function add(path: string, load: () => Buffer | Promise<Buffer>) {
    zip.addReadStreamLazy(path, (cb) => {
      Promise.resolve()
        .then(() => {
          if (res.destroyed) throw Error("Download interrupted");
          check();
          return load();
        })
        .then(
          (bytes) => cb(null, Readable.from(bytes)),
          cb as (error: Error) => void,
        );
    });
  }
  function next() {
    const { value: id, done } = ids.next();
    if (done) return zip.end();
    add(id + "/case.json", () => {
      const { state, files } = app.exportCase(id);
      for (const { name, key } of files)
        add(
          id + "/originals/" + name,
          async () => (await app.originalByKey(id, key)).bytes,
        );
      next();
      return Buffer.from(archive(state));
    });
  }
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="armillary.zip"');
  next();
  await pipeline(zip.outputStream, res);
}
