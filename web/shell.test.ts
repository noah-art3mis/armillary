import { test, expect } from "vitest";
import { render } from "svelte/server";
import Live from "./Live.svelte";
import Standalone from "../prototype/Standalone.svelte";

test("the guided example and investigator share graph controls but only the investigator can send messages", () => {
  const live = render(Live).body;
  expect(live).toContain('class="tagline">Observable AI fact checking</p>');
  const example = render(Standalone, { props: { show: async () => {} } }).body;
  for (const html of [live, example]) {
    expect(html).toContain('id="center-map"');
    expect(html).toContain('id="open-report"');
  }
  expect(example).toContain('id="trace"');
  expect(example).not.toContain('id="compose"');
  expect(live).not.toContain('id="trace"');
  expect(live).toContain('id="compose"');
  expect(live).not.toContain("The Springfield pet rumour");
});
