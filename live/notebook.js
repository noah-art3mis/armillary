import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatStep } from "./terminal.js";
import { reader } from "./reader.js";

// Write before notifying viewers. The raw event stream is also the one
// embedded in investigation.json when the run finishes.
export function notebook(dir, preference, claim) {
  const { language } = reader(null, preference, claim);
  return (step, report) => {
    const options = {
      flag: step.type === "claim" ? "wx" : "a",
      mode: 0o600,
      flush: true,
    };
    appendFileSync(
      resolve(dir, "events.jsonl"),
      JSON.stringify(step) + "\n",
      options,
    );
    const entry = formatStep(
      { ...step, report },
      false,
      report?.language ?? language,
    );
    appendFileSync(resolve(dir, "notebook.txt"), entry + "\n", options);
  };
}
