import { test } from "vitest";
import assert from "node:assert/strict";
import { controlDifferences } from "./tokens.ts";

const reference = {
  fontSize: "15px",
  fontFamily: "Plex",
  borderTopLeftRadius: "6px",
  height: "43px",
  paddingInlineStart: "16px",
};
test("style check identifies the exact deviation and expected value", () => {
  const actual = {
    ...reference,
    fontSize: "12px",
    height: "37px",
    color: "cyan",
  };
  const issues = controlDifferences(actual, reference, true);
  assert.deepEqual(issues, [
    { property: "fontSize", actual: "12px", expected: "15px" },
    { property: "height", actual: "37px", expected: "43px" },
  ]);
});
test("hidden and disabled controls can reveal typography drift without geometry noise", () => {
  assert.deepEqual(
    controlDifferences(
      {
        ...reference,
        height: "0px",
        fontFamily: "Arial",
        paddingInlineStart: "0px",
      },
      reference,
      false,
    ),
    [{ property: "fontFamily", actual: "Arial", expected: "Plex" }],
  );
  assert.deepEqual(controlDifferences(reference, reference, true), []);
});

test("circulation gives context without corroborating where the video was filmed", async () => {
  const { examples } = await import("./token-examples.ts");
  const finding = examples.find(
    (e) => e.type === "finding" && e.title.includes("circulated"),
  );
  assert.equal(finding?.relation, "context");
});
