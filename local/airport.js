// Deterministic Pi transcript, served only for the built-in North Bay case.
import {
  createModels,
  createAssistantMessageEventStream,
} from "@earendil-works/pi-ai";
import script from "../checks/fixtures/airport.json" with { type: "json" };
const item = (name) => script.find(([action]) => action === name)[1];
export const claim = item("record_claim").quote;
const { url, quote } = item("record_passage");
const bulletin = "https://example.org/airport/notice";
const records = new Map([
  [url, quote],
  [
    bulletin,
    "The passenger terminal closed on 12 May. Cargo flights were exempt.",
  ],
]);
export function airportResearch(store) {
  return {
    ...store,
    async search() {
      return {
        cost: 0,
        results: [
          { url, title: "Airport departure log" },
          { url: bulletin, title: "Closure notice" },
        ],
      };
    },
    async read(link) {
      if (!records.has(link)) throw Error("Unknown fictional record");
      const text = records.get(link);
      const file = await store.upload({
        type: "text/plain",
        name: link === url ? "Airport departure log" : "Airport closure notice",
        data: Buffer.from(text).toString("base64"),
      });
      return { ...file, url: link };
    },
  };
}
export function recorded(turns) {
  const model = {
    id: "airport",
    provider: "fixture",
    name: "North Bay",
    api: "openai-completions",
    contextWindow: 0,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  };
  const models = Object.assign(createModels(), {
    getModel: () => model,
    streamSimple(_, { messages }) {
      const content = turns(messages).map((part, i) =>
        typeof part === "string"
          ? { type: "text", text: part }
          : {
              type: "toolCall",
              id: "airport-" + messages.length + "-" + i,
              name: part[0],
              arguments: part[1],
            },
      );
      const reason = content.some((p) => p.type === "toolCall")
        ? "toolUse"
        : "stop";
      const stream = createAssistantMessageEventStream();
      stream.push({
        type: "done",
        reason,
        message: {
          role: "assistant",
          content,
          api: model.api,
          model: model.id,
          provider: model.provider,
          timestamp: Date.now(),
          stopReason: reason,
          usage: {
            ...model.cost,
            totalTokens: 0,
            cost: { ...model.cost, total: 0 },
          },
        },
      });
      return stream;
    },
  });
  return { models, model: { provider: model.provider, modelId: model.id } };
}
export function airportModel() {
  return recorded((messages) => {
    const prior = messages.filter((m) => m.role === "assistant");
    const outputs = messages
      .filter((m) => m.role === "toolResult" && !m.isError)
      .map((m) => m.content[0].text);
    const found = outputs.map((text) => {
      try {
        return JSON.parse(text);
      } catch {
        return {};
      }
    });
    const id = (key) =>
      found
        .flatMap((e) => [e, ...(e.assertions ?? [])])
        .find((e) => e.title === key)?.id;
    // The offline transcript only simulates follow-ups to the North Bay story.
    const users = messages.filter((m) => m.role === "user");
    for (const user of users.slice(1)) {
      const raw =
        typeof user.content === "string" ? user.content : user.content[0]?.text;
      let entry;
      try {
        entry = JSON.parse(raw);
      } catch {
        continue;
      }
      if (
        entry.type !== "message" ||
        found.some((e) => e.id === entry.id && e.intent)
      )
        continue;
      const intent = entry.title.trim().endsWith("?")
        ? "question"
        : /13 May|I meant|correction|wrong date/i.test(entry.title)
          ? "correction"
          : "instruction";
      return [["classify", { message: entry.id, intent }]];
    }
    if (users.length > 1 && found.at(-1)?.intent === "question")
      return [
        `The recorded flight log shows that NB24 departed on 12 May [${id("NB24 left at noon")}]. It cannot establish what happened on other dates.`,
      ];
    if (users.length > 1)
      return [
        "This recorded case only checks 12 May. I’ve saved your instruction. A different question needs a live investigation.",
      ];
    const question = "Did any flights leave on 12 May?";
    const parent = id(question);
    const passage = "NB24 left at noon";
    const assertion = "Cargo flight NB24 departed on 12 May at noon.";
    const finding = "A cargo departure rules out a complete closure";
    switch (prior.length) {
      case 0:
        return [
          [
            "record",
            {
              type: "question",
              title: question,
              scopes: [
                {
                  title: claim,
                  frame: "event",
                  roles: {
                    subject: "North Bay Airport",
                    predicate: "closed to all flights",
                    time: "12 May",
                  },
                },
              ],
              detail:
                "One recorded departure would disprove the claim that every flight stopped.",
              parent: "claim",
            },
          ],
        ];
      case 1:
        return [
          [
            "search",
            {
              parent,
              query: "North Bay Airport 12 May departures",
              purpose: "Find the airport’s own records for that day.",
            },
          ],
        ];
      case 2:
        return [
          ["read", { parent, url, purpose: "Look for an actual departure." }],
          [
            "read",
            {
              parent,
              url: bulletin,
              purpose: "Check whether the notice exempted cargo.",
            },
          ],
        ];
      case 3:
        return [
          [
            "quote",
            {
              parent: id("Airport departure log"),
              title: passage,
              quote,
              assertions: [
                {
                  title: assertion,
                  frame: "event",
                  roles: {
                    subject: "Cargo flight NB24",
                    predicate: "departed",
                    time: "12 May at noon",
                  },
                },
              ],
            },
          ],
        ];
      case 4:
        return [
          [
            "record",
            {
              parent,
              type: "finding",
              title: finding,
              detail: "NB24 departed during the reported closure.",
              links: [id(assertion)],
              relation: "contradicts",
            },
          ],
        ];
      case 5:
        return [
          [
            "record",
            {
              parent,
              type: "lead",
              title: "Check the passenger schedule",
              detail: "The cargo log leaves passenger service unresolved.",
            },
          ],
        ];
      case 6:
        return [
          [
            "record",
            {
              parent: "claim",
              type: "report",
              classification: "Refuted",
              title: "North Bay Airport stayed open to cargo flights on 12 May",
              detail:
                item("write_report").text +
                " The original source of the rumour is unknown. The departure settles the claim about all flights.",
              links: [id(finding)],
            },
          ],
        ];
      default:
        return [
          "The flight log settles the question about a complete closure.",
        ];
    }
  });
}
