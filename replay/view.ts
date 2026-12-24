import { reader } from "../prototype/reader.ts";
import { graphData, type Archive, type TimelineEvent } from "./archive.ts";
import { presentation } from "./layout.ts";
import { investigationLog } from "./log.ts";
import { trail } from "./trail.ts";

type Metric = Archive["metrics"][string];

function metricAt(
  value: Metric | undefined,
  index: number,
): Metric | undefined {
  if (Array.isArray(value)) return value[index];
  if (value && typeof value === "object") return value[index];
}

export function replayView(
  archive: Archive,
  events: TimelineEvent[],
  cursor: number,
) {
  const history = events.slice(0, cursor + 1);
  const last = history.at(-1);
  if (!last) return null;
  const result = last.type === "report" ? last.report : undefined;
  const locale = reader(
    archive.report ?? result,
    archive.plan.language,
    archive.events[0].text,
  );
  const { t } = locale;
  const model = graphData(history, result);
  const { records } = presentation(model, history, result, locale);
  if (result) {
    result.facts.forEach((fact, i) =>
      fact.citations.forEach((_, j) => {
        const match = metricAt(metricAt(archive.metrics.quoteMatches, i), j);
        records["citation-" + i + "-" + j].capture = t(
          match === true
            ? "Quote found"
            : match === false
              ? "Quote not found"
              : "No saved text to compare",
        );
      }),
    );
  }
  const status = t(
    last.type === "failed" ? "Investigation failed" : "Saved investigation",
  );
  return {
    archive,
    result,
    records,
    locale,
    status,
    entries: investigationLog(history, records, t),
    ...trail(records, model.edges, Boolean(result)),
  };
}

export type ReplayView = NonNullable<ReturnType<typeof replayView>>;
