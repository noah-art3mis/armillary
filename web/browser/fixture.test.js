import assert from "node:assert/strict";
import { test } from "vitest";
import { archive, openArchive } from "../../projections/archive.ts";
import { airport, failed, incomplete, running } from "./fixture.js";

for (const [status, prepare] of Object.entries({
  done: () => {},
  failed,
  incomplete,
  paused: running,
})) {
  test(`the ${status} browser fixture opens as a portable investigation`, () => {
    const state = airport();
    prepare(state);
    const portable = openArchive(archive(state));
    assert.equal(portable.status, status);
    assert.deepEqual(
      portable.events.map((event) => event.id),
      state.events.map((event) => event.id),
    );
  });
}
