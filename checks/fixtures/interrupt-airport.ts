// Exit without closing Pi after the bulletin was read but before saving its result.
import { openAirport } from "../durable-airport.ts";
const log = Promise.withResolvers<void>();
const airport = await openAirport(process.argv[2], {
  onTurn() {},
  onResult(id) {
    if (id === "log") log.resolve();
    return new Promise(() => {});
  },
  async read(id) {
    if (id === "bulletin") {
      await log.promise;
      await airport.correct("13 May");
      process.exit(0);
    }
  },
});
await (await airport.start()).wait();
throw Error("Expected the pending read to interrupt this process");
