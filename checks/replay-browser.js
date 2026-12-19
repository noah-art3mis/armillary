async (page) => {
  const at = "2026-12-19T02:00:00.000Z";
  const failed = {
    format: "armillary",
    version: 1,
    plan: { model: "fixture", strategy: "primary-first", evidence: "live-web" },
    events: [
      { type: "claim", at, text: "Airport closed" },
      { type: "start", at },
      { type: "failed", at },
    ],
    graph: {
      nodes: [{ id: "claim", type: "claim", text: "Airport closed" }],
      edges: [],
    },
    metrics: { status: "failed", toolCalls: 0 },
    report: null,
  };
  await page.evaluate((data) => {
    const control = document.querySelector("input[type=file]");
    const transfer = new DataTransfer();
    transfer.items.add(new File([JSON.stringify(data)], "test.json"));
    control.files = transfer.files;
    control.dispatchEvent(new Event("change"));
  }, failed);
  await page.locator(".point").first().waitFor();
  const status = await page.locator(".case [role=status]").textContent();
  if (status !== "Investigation failed") throw Error(status);
  return "passed";
}
