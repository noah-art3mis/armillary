import type { Page } from "playwright-core";
import type { EventKind, Failure, Investigation } from "../../domain/events.ts";

type Airport = Pick<
  Investigation,
  | "id"
  | "updatedAt"
  | "provider"
  | "modelId"
  | "budget"
  | "title"
  | "status"
  | "cost"
  | "modelCost"
  | "tokens"
  | "searchProvider"
  | "revision"
  | "events"
  | "failure"
  | "failures"
  | "uncertain"
> & {
  updatedAt: string;
  start?: string;
};
type Submission = {
  action?: string;
  target?: string;
  benchmark?: boolean;
  sampleId?: string;
  endPublishedDate?: string;
  provider?: string;
  modelId?: string;
  searchProvider?: string;
  budget?: number;
  files?: { data: string }[];
};
type Check = (ok: unknown, message: string) => void;

export const ids = {
  claim: "claim",
  cargo: "e1",
  lookup: "e2",
  source: "e3",
  passage: "e4",
  second: "e5",
  fact: "e6",
  dispatch: "e7",
  roster: "e8",
  photo: "e9",
  report: "e10",
  publisher: "e11",
  asked: "e12",
  explanation: "e13",
  proceed: "e14",
  progress: "e15",
  r1: "e16",
  r2: "e17",
  end: "e18",
};
export const caseId = "83fc4462-eef7-43c4-81f1-23eccc5f2012";
export const savedCaseId = "02db536a-bd05-4e9c-8a65-7fe05d2943c0";
export const priorCaseId = "f26716bf-548a-44a6-a8e7-cd15242c25ad";
export const casePath = `/api/cases/${caseId}`;

export const claim = "On 12 May, North Bay Airport closed to all flights.";
const timestamp = "2026-05-12T12:00:00Z";
export const incidentId = "80d372f9-34db-4e10-9809-3c1c34a1d488";

const item = <Kind extends EventKind, Extra extends object>(
  id: string,
  type: Kind,
  title: string,
  parent: string,
  extra: Extra,
  inspectorFields?: { cases: string[] } | { quote: string; locator: string },
) => {
  const event = { id, type, title, parent, ...extra, at: timestamp };
  Object.assign(event, inspectorFields);
  return event;
};

export function airport(): Airport {
  return {
    id: caseId,
    updatedAt: timestamp,
    provider: "openrouter",
    modelId: "openai/gpt-6-luna",
    budget: 1,
    title: claim,
    status: "done",
    cost: 0.031,
    modelCost: 0.024,
    tokens: 500,
    searchProvider: "exa",
    revision: 1,
    events: [
      { id: ids.claim, type: "claim", title: claim, at: timestamp },
      item(ids.cargo, "question", "Did cargo flights depart?", ids.claim, {
        detail:
          "The claim concerns all flights. One departure would disprove it.",
      }),
      item(
        ids.lookup,
        "search",
        "Look up 12 May departures",
        ids.cargo,
        {
          query: "North Bay departures",
          actor: "reader",
          status: "complete",
          cost: 0.007,
          results: [
            {
              title: "Departures by flight",
              url: "https://example.org/list",
              text: "| Departure table | |\n| --- | --- |\n| All times local | |\n| Gate | **B**<sup>[1]</sup> |\n\n<img src=x onerror=alert(1)> [unsafe](javascript:alert(1))\n\n| Flight | Time |\n|---|---|\n| NB24 | Noon |",
            },
          ],
        },
        { cases: [priorCaseId] },
      ),
      item(
        ids.source,
        "source",
        "Airport departure log",
        ids.lookup,
        {
          origin: "web",
          capturedAt: timestamp,
          detail:
            "Before ".repeat(100) +
            "Cargo flight NB24 departed at noon on 12 May." +
            " After".repeat(100) +
            "\n\n| Flight | | Time |\n| --- | --- | --- |\n" +
            "| NB02 | | Dawn |\n".repeat(45) +
            "| NB23<sup>7</sup> | | Morning |\n| NB24 | | Noon |\n| NB25 | | Evening |",
          url: "https://example.org/airport/flight-log",
          original: `${casePath}/original/${ids.source}`,
        },
        {
          quote: "Cargo flight NB24 departed at noon on 12 May.",
          locator: "12 May",
        },
      ),
      item(ids.passage, "passage", "Noon departure", ids.source, {
        locator: "Characters 701–744",
        quote: "Cargo flight NB24 departed at noon on 12 May.",
      }),
      item(ids.second, "passage", "Departure time", ids.source, {
        quote: "NB24 | | Noon",
      }),
      item(ids.fact, "finding", "A cargo flight took off at noon", ids.source, {
        relation: "contradicts",
        stance: "Unsupported",
        links: [ids.passage, ids.second],
        detail:
          `The departure rules out a closure to all flights [${ids.passage}]. ` +
          "North Bay cargo records. ".repeat(12),
      }),
      item(ids.dispatch, "lead", "Check the dispatch log", ids.cargo, {
        status: "open",
      }),
      item(ids.roster, "lead", "Read the roster", ids.cargo, {
        status: "pursued",
      }),
      item(ids.photo, "source", "Notice image", ids.claim, {
        mime: "image/png",
        origin: "upload",
        capturedAt: timestamp,
        original: `${casePath}/original/${ids.photo}`,
        regions: [
          {
            location: "Top",
            text: "Airport notice",
            description: "",
            uncertainty: "",
          },
          {
            location: "Bottom",
            text: "12 May",
            description: "",
            uncertainty: "",
          },
        ],
      }),
      item(
        ids.report,
        "report",
        "Verdict: claim refuted – cargo flights continued",
        ids.claim,
        {
          classification: "Refuted",
          detail: `## Answer\nNorth Bay stayed open [${ids.passage}, ${ids.second}]. Check: (1) **cargo** flights; (2) passenger records.\n\n<img src=x onerror=alert(1)>`,
          links: [ids.fact],
        },
      ),
    ],
  };
}

export function running(data: Airport) {
  Object.assign(data, { status: "running", start: "ticket?", revision: 2 });
}

export function failed(data: Airport) {
  const failure: Failure = {
    code: "internal",
    stage: "investigation",
    recovery: "retry",
    incidentId,
    at: timestamp,
  };
  Object.assign(data, {
    status: "failed",
    failure,
    failures: [failure],
    budget: 0.5,
    uncertain: true,
  });
}

export function incomplete(data: Airport) {
  Object.assign(data, {
    status: "incomplete",
    events: [
      data.events[0],
      item(ids.publisher, "search", "Look for the schedule", ids.claim, {
        query: "Airport schedule",
        results: [
          {
            url: "https://time.example/",
            title: "News",
            text: "[Earlier](https://skywire.example/schedule)",
          },
          { url: "https://new.example/", title: "Short name" },
          { url: "https://newbay.example/", title: "Airport" },
          { url: "https://skywire.example/schedule", title: "Schedule" },
        ],
      }),
      ...data.events
        .slice(1)
        .map((e) => (e.type === "report" ? { ...e, status: "outdated" } : e)),
      item(ids.asked, "message", "Why?", ids.claim, {
        actor: "user",
        intent: "question",
      }),
      item(ids.explanation, "note", "Investigator", ids.claim, {
        actor: "investigator",
        detail: `See the record [${ids.passage}].`,
      }),
      item(ids.proceed, "instruction", "Check departures", ids.claim, {
        actor: "user",
        intent: "instruction",
      }),
      item(ids.progress, "note", "Investigator", ids.claim, {
        actor: "investigator",
        detail: "Checking the date of the departure.",
      }),
      ...[ids.r1, ids.r2].map((id) =>
        item(id, "execution", "Rejected record", ids.claim, {
          actor: "reader",
          detail: `${ids.source} (source): Quote this passage first.`,
        }),
      ),
      item(ids.end, "note", "Investigator", ids.claim, {
        actor: "investigator",
        detail: `SkyWire [${ids.source}]. Time will tell. Unknown [e999].\n\nSee SkyWire and New Bay.`,
      }),
    ],
  });
}

export async function setup(page: Page) {
  const data = airport();
  const requests: Submission[] = [];
  const deletions: string[] = [];
  const saved = {
    id: savedCaseId,
    title: "Old case",
    graph: [
      [-1, "Main claim", null],
      [0, "Finding", "supports"],
      [0, "Finding", "contradicts"],
    ],
    status: "done",
    updatedAt: data.events[0].at,
  };
  let cases = [saved];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    if (req.method() === "GET" && req.url().endsWith("/api/cases"))
      return route.fulfill({ json: cases });
    if (req.method() === "DELETE") {
      deletions.push(req.url());
      cases = [];
      return route.fulfill({ status: 204 });
    }
    if (req.url().endsWith("/multifc-dev"))
      return route.fulfill({
        json: [
          {
            id: "multifc-dev-bay",
            claim: "Bay development",
            metadata: { checker: "Lee", categories: "['travel', 'flights']" },
          },
        ],
      });
    if (req.url().endsWith("/multifc-dev/bay"))
      return route.fulfill({
        json: { claim: "Bay development", label: "Mostly true" },
      });
    if (req.url().endsWith("/factck"))
      return route.fulfill({
        json: [
          {
            id: "factck-2",
            claim: "Aeroporto aberto",
            metadata: { checker: "North Bay", published: "2019-01-02" },
          },
        ],
      });
    if (req.url().endsWith("/factck/2"))
      return route.fulfill({
        json: { claim: "Aeroporto aberto", label: "Verdadeiro" },
      });
    if (req.url().endsWith("/druid"))
      return route.fulfill({
        json: [
          {
            id: "druid-bay_1",
            claim: "Airport open",
            metadata: { passages: 3 },
          },
        ],
      });
    if (req.url().endsWith("/druid/bay_1"))
      return route.fulfill({
        json: {
          claim: "Airport open",
          label: "Half True",
          evidence: [
            {
              text: "Cargo only",
              relevant: true,
              stance: "insufficient-supports",
            },
          ],
        },
      });
    if (req.url().endsWith("/averitec/17"))
      return route.fulfill({
        json: {
          claim,
          label: "Refuted",
          justification: "Cargo flights continued.",
          questions: [
            {
              question: "Any flights?",
              answers: [
                {
                  answer: "Yes",
                  source_url: "https://example.org/log",
                  cached_source_url: "javascript:alert(1)",
                },
              ],
            },
          ],
        },
      });
    if (req.url().endsWith("/averitec"))
      return route.fulfill({
        json: [
          {
            claim: "Other fictional case",
            id: "averitec-3",
            metadata: { formats: [] },
          },
          {
            claim,
            id: "averitec-17",
            metadata: {
              speaker: "Pat",
              location: "CA",
              reportingSource: "Bay News",
              types: ["Numerical Claim"],
              strategies: ["Consultation"],
              reannotation: false,
              answerTypes: ["Boolean", "Extractive"],
              formats: ["Video", "PDF"],
            },
            endPublishedDate: "2025-05-13T00:00:00.000Z",
          },
        ],
      });
    if (req.method() === "POST") {
      requests.push(req.postDataJSON());
      cases = [{ ...saved, id: data.id, title: data.title }];
    }
    await route.fulfill({
      json: req.url().endsWith("/config")
        ? {
            searchProviders: [{ id: "exa", label: "Exa", available: true }],
            providers: [
              { id: "openrouter", label: "OpenRouter", available: true },
              {
                id: "unconfigured",
                label: "Unconfigured",
                available: false,
                reason: "Missing provider key.",
              },
              { id: "airport", available: true, label: "Airport" },
            ],
            cases,
          }
        : data,
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(page.url().split("#")[0]);
  const problems: string[] = [];
  const check: Check = (ok, message) => {
    if (!ok) problems.push(message);
  };
  function finish() {
    if (problems.length) throw Error(problems.join(", "));
    if (errors.length) throw Error(errors.join("\n"));
    return "passed";
  }
  return { data, requests, deletions, check, problems, finish };
}

export async function chooseModel(
  page: Page,
  check: Check,
  provider: string,
  index = 0,
) {
  await page.click("#funding-button");
  await page.click("#provider");
  check(
    (await page.locator('#models [data-provider="openrouter"]').count()) === 4,
    "Expected four OpenRouter choices",
  );
  await page
    .locator('#models [data-provider="' + provider + '"]')
    .nth(index)
    .click();
  if (provider !== "unconfigured") await page.click("#close-settings");
}

export async function submit(page: Page) {
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.locator(`#node-${ids.claim}`).waitFor();
}
