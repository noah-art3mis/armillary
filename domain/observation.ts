import type {
  Investigation,
  InvestigationEvent as Event,
  Description,
  Assertion,
  Document,
  Selector,
} from "./events.ts";
import { PublicError } from "./rejection.ts";
import { verify } from "./evidence.ts";
import { eventAt, node, inactive } from "./investigation.ts";
import { describe } from "./frames.ts";

type Quote = {
  title: string;
  quote: string;
  region?: number;
  assertions?: Description[];
};
function select(
  doc: Document,
  source: Event,
  { quote, region }: Quote,
): {
  quote: string;
  locator: string;
  selector: Selector;
  actor?: string;
  uncertainty?: string;
  region?: number;
  url?: string;
} {
  if (doc?.regions) {
    const area = Number.isInteger(region) && doc.regions[region!];
    if (
      !area ||
      !quote?.trim() ||
      ![area.text, area.description].some((value) => value.includes(quote))
    )
      throw new PublicError(
        "Select a zero-based image region and copy its transcription or description exactly.",
      );
    return {
      region,
      quote,
      locator: area.location,
      selector: { type: "FragmentSelector", value: area.location },
      uncertainty: area.uncertainty,
      actor: source.actor,
    };
  }
  if (region !== undefined)
    throw new PublicError("Only image observations have regions.");
  const exact = doc && verify(doc, quote);
  if (!exact)
    throw new PublicError(
      source.id +
        " (" +
        source.type +
        "): Use quote with a saved source ID and copy its text exactly.",
    );
  let url = doc.url;
  if (url) {
    const link = new URL(url);
    link.hash =
      link.hash.split(":~:")[0] +
      ":~:text=" +
      encodeURIComponent(quote).replaceAll("-", "%2D");
    url = link.href;
  }
  return {
    ...exact,
    selector: { type: "TextQuoteSelector", exact: quote },
    url,
    actor: "reader",
  };
}

function attach(
  index: number,
  observations: Event[],
  descriptions: Assertion[],
  at: string,
) {
  const links = observations.map((e) => e.id);
  return descriptions.map((data, i) =>
    eventAt(
      index + i,
      {
        ...data,
        type: "assertion",
        parent: links[0],
        links,
        detail: "",
      },
      at,
    ),
  );
}

export function capture(
  state: Investigation,
  source: Event,
  args: Quote,
  at: string,
) {
  const selected = select(state.documents[source.id], source, args);
  // Validate the entire extraction before writing any part of it.
  const descriptions =
    args.assertions === undefined ? [] : describe(args.assertions, [selected]);
  const event = eventAt(
    state.events.length,
    {
      ...selected,
      type: "observation",
      title: args.title,
      parent: source.id,
      original: source.original,
      detail: "",
    },
    at,
  );
  const assertions = attach(state.events.length + 1, [event], descriptions, at);
  return { events: [event, ...assertions], reply: { ...event, assertions } };
}

export function organize(
  state: Investigation,
  args: { parent: string; links?: string[]; assertions: Description[] },
  at: string,
) {
  const observations = [...new Set([args.parent, ...(args.links ?? [])])].map(
    (id) => node(state, id),
  );
  for (const item of observations)
    if (item.type !== "observation" || inactive(state, item))
      throw new PublicError(
        item.id + " must be a current observation. Use quote first.",
      );
  const assertions = attach(
    state.events.length,
    observations,
    describe(args.assertions, observations as Event<"observation">[]),
    at,
  );
  return { events: assertions, reply: { assertions } };
}
