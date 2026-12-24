import type { TimelineEvent } from "./archive.ts";

export function playTimeline(
  events: readonly TimelineEvent[],
  cursor: number,
  advance: (cursor: number) => void,
  finish: () => void,
) {
  const times = events.map(({ at }) => Date.parse(at));
  const offset = times[cursor] - performance.now();
  let frame = requestAnimationFrame(step);
  function step(now: number) {
    let next = cursor;
    while (times[next + 1] <= now + offset) next++;
    if (next !== cursor) advance((cursor = next));
    if (cursor === times.length - 1) finish();
    else frame = requestAnimationFrame(step);
  }
  return () => cancelAnimationFrame(frame);
}
