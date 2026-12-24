import { test } from "vitest";
import assert from "node:assert/strict";
import { figures } from "./constellations.ts";
import { starDetails, sources } from "./star-cards.ts";
import { translate } from "./language.ts";

test("every plotted star has offline measurements, translated observations and sources", () => {
  for (const [hip] of figures.flatMap((f) => f.stars)) {
    const star = starDetails(hip);
    assert.match(star.bayer, /^[α-ω]/);
    assert.match(star.color, /^#[0-9a-f]{6}$/);
    assert.ok(Number.isFinite(star.bv) && star.lightYears > 0 && star.spectrum);
    for (const source of [
      star.distanceSource,
      star.typeSource,
      star.factSource,
      "d3",
    ] as const) {
      assert.equal(new URL(sources[source][1]).protocol, "https:");
    }
    for (const locale of ["pt-BR", "es"]) {
      const t = translate(locale);
      assert.notEqual(t(star.observation), star.observation);
      assert.notEqual(t(star.kind), star.kind);
    }
  }
});
test("Orion uses the Belt study for distance and a redder color for Betelgeuse than Rigel", () => {
  assert.equal(starDetails(24436).bayer, "β Ori");
  assert.equal(starDetails(24436).lightYears, 860);
  assert.equal(starDetails(27989).lightYears, 650);
  assert.equal(starDetails(27989).distanceSource, "hubble");
  for (const hip of [25930, 26311, 26727])
    assert.equal(starDetails(hip).distanceSource, "belt");
  assert.equal(starDetails(54061).spectrum, "K0 III");
  const red = starDetails(27989),
    blue = starDetails(24436);
  assert.ok(
    red.bv > blue.bv &&
      red.color.startsWith("#ff") &&
      blue.color.endsWith("ff"),
  );
});
