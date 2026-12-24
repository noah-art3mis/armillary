import type { RecordedTurns } from "../../fixtures/airport.ts";
import { present } from "../fixtures/present.ts";
import { toolData, toolResult, type ToolResult } from "../fixtures/messages.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { openCases } from "../../adapters/workspace.ts";
import { document, fake, input, setup } from "./fixtures.ts";

test("airport connects an actual quoted passage to the report and reopens offline", async (t) => {
  const { app, dir } = await setup(t);
  const initial = await app.create({ provider: "airport" });
  const result = await app.idle(initial.id);
  assert.equal(result.status, "done", JSON.stringify(result.events.at(-1)));
  assert.equal(
    result.events.find((e) => e.type === "report")?.title,
    "North Bay Airport stayed open to cargo flights on 12 May",
  );
  const { reportText } = await import("../../web/report-text.ts");
  assert.doesNotMatch(
    reportText({ ...result, status: present(result.status) }),
    /Uploads/,
  );
  const passage = present(result.events.find((e) => e.type === "observation"));
  assert.match(passage.quote, /NB24/);
  const source = present(result.events.find((e) => e.id === passage.parent));
  assert.match(present(source.original), /original/);
  assert.match(
    (await app.original(initial.id, source.id)).bytes.toString(),
    /NB24/,
  );
  const finding = present(result.events.find((e) => e.type === "finding"));
  const assertion = present(result.events.find((e) => e.type === "assertion"));
  assert.deepEqual(assertion.links, [passage.id]);
  assert.deepEqual(finding.links, [assertion.id]);
  assert.ok(
    result.events.find((e) => e.type === "report")?.links.includes(finding.id),
  );
  assert.equal(result.cost, 0);
  await app.close();
  const viewer = openCases({ dir });
  assert.deepEqual(await viewer.get(initial.id), result);
  const [saved] = viewer.list();
  const { mapEvents } = await import("../../web/events.ts");
  const cards = mapEvents(result.events, new Set());
  const ids = Object.keys(cards);
  assert.deepEqual(
    saved.graph,
    ids.map((id) => {
      const e = present(result.events.find((e) => e.id === id));
      return [
        cards[id].parent ? ids.indexOf(cards[id].parent) : -1,
        cards[id].kind,
        e.classification ?? e.relation ?? null,
      ];
    }),
  );
  assert.equal((await viewer.list()).length, 1);
  await viewer.remove(initial.id);
  assert.deepEqual(await viewer.list(), []);
  await viewer.close();
});

test("a rejected finding and report give typed repair advice and leave a resumable incomplete case", async (t) => {
  const feedback: ReturnType<typeof toolData>[] = [];
  const record = (
    type: string,
    links: string[],
  ): ReturnType<RecordedTurns>[number] => [
    "record",
    {
      type,
      links,
      title: "Cargo",
      ...(type === "report" ? { classification: "Supported" } : {}),
      detail: "Check the log",
      parent: "claim",
      relation: "supports",
    },
  ];
  const steps: ReturnType<RecordedTurns>[] = [
    [
      [
        "search",
        { parent: "claim", query: "airport", purpose: "Find the source" },
      ],
    ],
    [record("finding", ["e2", "e1", "missing"])],
    [record("report", ["claim"])],
    ["Looks true."],
    [
      [
        "quote",
        {
          parent: "e1",
          title: "Flight",
          quote: "NB24 departed",
          assertions: [
            {
              title: "NB24 departed",
              frame: "event",
              roles: { subject: "NB24", predicate: "departed" },
            },
          ],
        },
      ],
    ],
    [record("finding", ["e7"])],
    [record("report", ["e8"])],
    ["Done."],
  ];
  const { app } = await setup(
    t,
    fake(
      (ms) => {
        const last = toolResult(ms.at(-1));
        if (last?.isError) feedback.push(toolData(last));
        return steps.shift() ?? ["Stop"];
      },
      { search: async () => ({ results: [], cost: 0 }) },
    ),
  );
  const { id } = await app.create({ ...input, files: [document] });
  const state = await app.idle(id);
  assert.equal(state.status, "incomplete");
  assert.equal(state.events.filter((e) => e.type === "execution").length, 2);
  assert.ok(!state.events.some((e) => e.type === "gap"));
  assert.deepEqual(
    present(feedback[0].invalid).map((i) => [i.id, i.type]),
    [
      ["e2", "search"],
      ["e1", "source"],
      ["missing", "unknown"],
    ],
  );
  assert.match(present(feedback[0].invalid)[0].action, /read.*quote/i);
  assert.match(present(feedback[0].invalid)[1].action, /quote/i);
  assert.match(present(feedback[1].invalid)[0].action, /finding.*gap/i);
  assert.equal(app.list()[0].status, "incomplete");
  await app.act(id, { action: "resume" });
  const done = await app.idle(id);
  assert.equal(done.status, "done");
  assert.equal(done.events.at(-1)?.type, "report");
  assert.deepEqual(done.events.at(-1)?.links, ["e8"]);
  await assert.rejects(app.act(id, { action: "resume" }));
});

test("an unknown quote parent directs the investigator to a saved source", async (t) => {
  let feedback: ReturnType<typeof toolData> | undefined;
  const { app } = await setup(
    t,
    fake((ms) => {
      const last = toolResult(ms.at(-1));
      if (last?.isError) {
        feedback = toolData(last);
        return ["Stop"];
      }
      return [
        [
          "quote",
          { parent: "missing", title: "Quoted", quote: "No flight left" },
        ],
      ];
    }),
  );
  await app.idle((await app.create(input)).id);
  assert.match(present(present(feedback).invalid)[0].action, /saved source/i);
});

test("reject invented quotations and evidence based only on a search hit", async (t) => {
  const replies: ToolResult[] = [];
  const { app } = await setup(
    t,
    fake((messages) => {
      const n = messages.filter((m) => m.role === "assistant").length;
      if (!n)
        return [
          ["quote", { parent: "e1", title: "Quoted", quote: "No flight left" }],
        ];
      replies.push(present(toolResult(messages.at(-1))));
      if (n === 1)
        return [
          [
            "record",
            {
              parent: "claim",
              type: "finding",
              title: "No departure",
              detail: "Search result",
              links: ["e1"],
              relation: "supports",
            },
          ],
        ];
      return ["No verified support."];
    }),
  );
  const { events } = await app.idle(
    (await app.create({ ...input, files: [document] })).id,
  );
  assert.equal(replies.length, 2);
  assert.ok(replies.every((r) => r.isError));
  assert.ok(
    !events.some((e) =>
      ["observation", "assertion", "finding"].includes(e.type),
    ),
  );
  assert.equal(events.filter((e) => e.type === "execution").length, 2);
  assert.ok(!events.some((e) => e.type === "gap"));
});

test("publisher links identify the checked passage, saved sources retain version and time", async (t) => {
  const { app } = await setup(t);
  const { id } = await app.create({ provider: "airport" });
  const { events } = await app.idle(id);
  assert.match(
    present(events.find((e) => e.type === "observation")?.url),
    /:~:text=/,
  );
  assert.ok(events.find((e) => e.type === "source")?.sha256);
});

test("unreadable documents are explicit gaps", async (t) => {
  const { app } = await setup(
    t,
    fake(() => ["No evidence."]),
  );
  const { id } = await app.create({
    ...input,
    files: [
      {
        name: "empty.pdf",
        type: "application/pdf",
        data: Buffer.from("%PDF-").toString("base64"),
      },
    ],
  });
  assert.ok(
    (await app.idle(id)).events.some(
      (e) => e.type === "gap" && e.parent === "e1",
    ),
  );
});

test("PDF passage carries the exact cited page for inspection", async (t) => {
  const { app } = await setup(
    t,
    fake(
      (ms) =>
        ms.some((m) => m.role === "assistant")
          ? ["Done."]
          : [["quote", { parent: "e1", title: "Departure", quote: "Flight" }]],
      {
        upload: async () => ({
          origin: "upload",
          at: "2026-01-01T00:00:00.000Z",
          key: "fixture",
          mime: "application/pdf",
          title: "Log",
          pages: ["Introduction", "Flight confirmed"],
          text: "Introduction Flight confirmed",
        }),
      },
    ),
  );
  const { id } = await app.create({ ...input, files: [document] });
  const { events } = await app.idle(id);
  assert.deepEqual(events[1].pages, ["Introduction", "Flight confirmed"]);
  assert.equal(events[2].pageText, "Flight confirmed");
});

test("missing and empty report links get distinct diagnostics and usable repair IDs", async (t) => {
  const draft = {
    parent: "claim",
    type: "report",
    title: "Cargo",
    detail: "No log",
    classification: "Not Enough Evidence",
  };
  const feedback: string[] = [];
  const steps: ReturnType<RecordedTurns>[] = [
    [
      [
        "record",
        {
          parent: "claim",
          type: "gap",
          title: "No log",
          detail: "Missing log",
        },
      ],
    ],
    [["record", draft]],
    [["record", { ...draft, links: [] }]],
    [["record", { ...draft, links: ["e1"] }]],
    ["Done"],
  ];
  const { app } = await setup(
    t,
    fake((ms) => {
      const last = toolResult(ms.at(-1));
      if (last?.isError) feedback.push(present(toolData(last).error));
      return steps.shift() ?? ["Stop"];
    }),
  );
  const { id } = await app.create(input);
  const state = await app.idle(id);
  const errors = state.events.filter((e) => e.type === "execution");
  assert.equal(errors.length, 2);
  assert.match(errors[0].detail!, /links field is missing/);
  assert.match(errors[1].detail!, /links array is empty/);
  assert.equal(feedback.length, 2);
  for (const reply of feedback) assert.match(reply, /Available IDs \["e1"\]/);
  assert.equal(state.status, "done");
});

test("the model sees mandatory report links without requiring links on notes", async (t) => {
  const { recorded } = await import("../../fixtures/airport.ts");
  const { validateToolArguments } =
    await import("@earendil-works/pi-ai/utils/validation");
  const connection = recorded(() => ["Done"]);
  const stream = connection.models.streamSimple;
  let schema: object | undefined;
  connection.models.streamSimple = (model, context, options) => {
    const tools =
      context.tools ??
      context.messages.flatMap((m) =>
        m.role === "system" ? (m.toolsAdded ?? []) : [],
      );
    schema = tools.find((tool) => tool.name === "record")?.parameters;
    return stream(model, context, options);
  };
  const { app } = await setup(t, {
    providers: { connect: async () => connection },
  });
  await app.idle((await app.create(input)).id);
  const tool = { name: "record", description: "", parameters: present(schema) };
  const call = (type: string, fields: object = {}) =>
    validateToolArguments(tool, {
      type: "toolCall",
      id: "test",
      name: "record",
      arguments: {
        type,
        parent: "claim",
        title: "Airport",
        detail: "Log",
        ...fields,
      },
    });
  call("note");
  call("report", { classification: "Refuted", links: ["e8"] });
  assert.throws(() => call("report", { classification: "Refuted" }), /links/);
  assert.throws(() => call("report", { classification: "Refuted", links: [] }));
});
