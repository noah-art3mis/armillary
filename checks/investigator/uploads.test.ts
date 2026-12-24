import { present } from "../fixtures/present.ts";
import { toolData, toolResult } from "../fixtures/messages.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { fake, input, setup } from "./fixtures.ts";

test("image observations reach the text model and the saved image stays local", async (t) => {
  let prompt = "";
  let priorImage: string | undefined;
  let reply: ReturnType<typeof toolData> | undefined;
  const { app } = await setup(
    t,
    fake(
      (messages) => {
        if (priorImage) {
          const last = toolResult(messages.at(-1));
          if (!last)
            return [
              [
                "prior",
                {
                  parent: "claim",
                  purpose: "Inspect the banner",
                  query: "Flights",
                  caseId: priorImage,
                  sourceId: "e1",
                },
              ],
            ];
          if (reply) return ["Done."];
          reply = toolData(last);
          if (reply.regions)
            return [
              [
                "quote",
                {
                  parent: reply.id,
                  region: 0,
                  quote: reply.regions[0].text,
                  title: "Banner",
                },
              ],
            ];
          return ["No regions."];
        }
        prompt = JSON.stringify(messages);
        return ["Date unknown."];
      },
      {
        interpret: async () => ({
          text: "Flights cancelled",
          regions: [
            {
              location: "Banner",
              text: "Flights cancelled",
              description: "",
              uncertainty: "Date obscured",
            },
          ],
          observations: ["The date is obscured."],
          reader: "reader",
          cost: 0.04,
        }),
      },
    ),
  );
  const image = {
    name: "closure.png",
    type: "image/png",
    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  };
  const { id } = await app.create({ ...input, files: [image] });
  const result = await app.idle(id);
  assert.match(prompt, /Flights cancelled/);
  assert.match(prompt, /regions.*Banner/);
  assert.match(prompt, /obscured/);
  assert.ok(!prompt.includes(image.data));
  assert.equal(result.cost, 0.04);
  assert.equal(result.events[1].mime, "image/png");
  assert.equal(result.events[1].regions?.[0].uncertainty, "Date obscured");
  assert.ok(!JSON.stringify(result).includes(image.data));
  assert.equal(
    (await app.original(id, "e1")).bytes.toString("base64"),
    image.data,
  );
  priorImage = id;
  const copied = await app.idle((await app.create(input)).id);
  assert.deepEqual(present(reply).regions, result.events[1].regions);
  assert.equal(
    copied.events.find((e) => e.type === "observation")?.quote,
    "Flights cancelled",
  );
});

test("disconnect during interpretation stops later images and the investigator", async (t) => {
  const started = Promise.withResolvers<void>();
  let reads = 0,
    turns = 0;
  const { app } = await setup(t, {
    defer: true,
    ...fake(
      () => {
        turns++;
        return ["Done."];
      },
      {
        interpret: async (_, { signal }) => {
          reads++;
          started.resolve();
          await new Promise((resolve) =>
            signal.addEventListener("abort", resolve),
          );
          throw Object.assign(Error("Interrupted"), { uncertain: true });
        },
      },
    ),
  });
  const image = {
    name: "closure.png",
    type: "image/png",
    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  };
  const task = app.create({ ...input, files: [image, image] });
  const result = await Promise.race([task, started.promise]);
  assert.ok(result);
  assert.equal(reads, 0);
  const leave = app.watch(result.id, () => {}, result.start);
  await started.promise;
  leave();
  const state = await app.idle(result.id);
  assert.equal(state.status, "paused");
  assert.equal(state.uncertain, true);
  assert.equal(reads, 1);
  assert.equal(turns, 0);
});
