import { replayStops } from "./events.js";
import type { Snapshot } from "../projections/snapshot.ts";

// Portable archives can omit model accounting fields from the live snapshot.
export type Investigation = Omit<Snapshot, "modelCost" | "tokens"> &
  Partial<Pick<Snapshot, "modelCost" | "tokens">> & {
    status: NonNullable<Snapshot["status"]>;
  };
export type ReplayFrame = Omit<Investigation, "status"> & {
  status: "replaying";
  readOnly: true;
};

export function caseActions({
  status,
  provider,
  readOnly,
}: Pick<Investigation | ReplayFrame, "status" | "provider" | "readOnly">) {
  const resumable =
    status === "paused" || status === "failed" || status === "incomplete";
  const writable = !readOnly && status !== "replaying";
  return {
    run: !writable
      ? null
      : status === "running"
        ? "Pause"
        : resumable
          ? "Resume"
          : null,
    budget: writable && resumable && provider !== "airport",
    compose: writable && status !== "paused" && status !== "failed",
    replay: status !== "replaying" && status !== "running",
  };
}

export class Playback {
  readonly original: Investigation;
  readonly #stops: number[];
  constructor(original: Investigation) {
    this.original = original;
    this.#stops = replayStops(original.events);
  }

  get length() {
    return this.#stops.length;
  }

  frame(index: number): ReplayFrame {
    return {
      ...this.original,
      readOnly: true,
      status: "replaying",
      events: this.original.events.slice(0, this.#stops[index]),
    };
  }
}
