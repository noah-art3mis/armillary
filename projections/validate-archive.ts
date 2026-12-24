import type { InvestigationEvent as Event } from "../domain/events.ts";
import { file } from "./archive-schema.ts";
import { resolveReferences } from "../domain/references.ts";
import { isObservation } from "../domain/premises.ts";
import {
  validateAssertion,
  scopeStatements,
  describe,
  validateAssessment,
} from "../domain/frames.ts";
import { restoreHistory } from "../domain/history.ts";
import { assessHistory } from "../domain/dependencies.ts";
import { dialogue } from "../domain/conversation.ts";

function verifyObservation(e: Event<"observation" | "passage">, parent: Event) {
  if (parent.type !== "source" || !e.quote?.trim())
    throw Error("Invalid observation");
  if (e.type === "observation" && e.selector?.type === "FragmentSelector") {
    const region = parent.regions?.[e.region!];
    if (
      !region ||
      region.location !== e.selector.value ||
      ![region.text, region.description].some((part) =>
        part.includes(e.quote),
      ) ||
      region.uncertainty !== e.uncertainty
    )
      throw Error("Invalid region in saved source");
    return;
  }
  if (
    e.region !== undefined ||
    (e.type === "observation" && parent.regions) ||
    (e.type === "observation" &&
      (e.selector?.type !== "TextQuoteSelector" ||
        e.selector.exact !== e.quote)) ||
    (e.pageText !== undefined &&
      (!parent.pages?.includes(e.pageText) || !e.pageText.includes(e.quote))) ||
    ![parent.detail, ...(parent.pages ?? [])].some((body) =>
      body?.includes(e.quote),
    )
  )
    throw Error("Quotation missing from saved source");
}

export function snapshot(input: unknown) {
  const parsed = file.parse(input);
  const data = { ...parsed, events: parsed.events as Event[] };
  const seen = new Map<string | undefined, Event>();

  for (const e of data.events) {
    const parent = seen.get(e.parent);
    const links = (e.links ?? []).map((key) => seen.get(key)!);
    if (seen.has(e.id) || links.some((link) => !link))
      throw Error("Invalid archive reference");
    if (e.references) {
      const expected = resolveReferences(data.events, e.title);
      if (
        (e.type !== "message" &&
          !(
            e.actor === "user" &&
            e.intent === e.type &&
            ["instruction", "correction"].includes(e.type)
          )) ||
        expected.length !== e.references.length ||
        e.references.some(
          ({ label, id }, i) =>
            !seen.has(id) ||
            expected[i].id !== id ||
            expected[i].label !== label,
        )
      )
        throw Error("Invalid message reference");
    }
    if (seen.size === 0) {
      if (e.type !== "claim" || e.id !== "claim" || e.parent)
        throw Error("Missing original claim");
    } else if (!parent || e.type === "claim") throw Error("Invalid thread");
    if (isObservation(e)) verifyObservation(e, parent!);
    if (e.scopes) {
      if (e.type !== "question") throw Error("Invalid scope");
      for (const scope of e.scopes) validateAssertion(scope);
      const original = scopeStatements(e.scopes, data.events[0].title);
      if (
        original.some(
          (s, i) =>
            s.frame !== e.scopes![i].frame ||
            s.missing.length !== e.scopes![i].missing.length ||
            Object.keys(s.roles).length !==
              Object.keys(e.scopes![i].roles).length,
        )
      )
        throw Error("Invalid scope: role must come from the submission");
    }
    if (e.type === "assertion") {
      if (
        !links.length ||
        !e.links.includes(e.parent) ||
        links.some((link) => link.type !== "observation")
      )
        throw Error("Invalid assertion observations");
      validateAssertion(e);
      describe([e], links as Event<"observation">[]);
    }
    if (
      e.checks?.some(
        ({ target }) =>
          !["question", "assertion"].includes(seen.get(target)?.type ?? ""),
      )
    )
      throw Error("Invalid assessment target");
    if (e.resolves?.some((id) => seen.get(id)?.type !== "gap"))
      throw Error("Invalid gap reference");
    if (
      e.type === "finding" &&
      (!e.relation ||
        !links.length ||
        links.some(
          (link) => !["passage", "assertion", "finding"].includes(link.type),
        ))
    )
      throw Error("Invalid finding premises");
    if (
      e.type === "report" &&
      (!links.length ||
        links.some((link) => !["finding", "gap"].includes(link.type)))
    )
      throw Error("Invalid report references");
    seen.set(e.id, e);
  }
  // Resolve historical rejections and stale dependencies before checking live decisions.
  restoreHistory(data);
  let structured = false;
  assessHistory(dialogue(data.events).investigation, (history, e) => {
    if (e.scopes || e.type === "assertion" || e.material !== undefined)
      structured = true;
    const inactive = ["stopped", "outdated"].includes(e.status ?? "");
    if (
      !inactive &&
      (e.role !== undefined ||
        e.material !== undefined ||
        e.checks ||
        e.resolves ||
        (e.type === "report" && structured))
    ) {
      validateAssessment(history, e);
    }
  });
  return data;
}
