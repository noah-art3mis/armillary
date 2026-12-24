import { flushSync, mount, unmount } from "svelte";
import DesignTokens from "./DesignTokens.svelte";
import type { RenderInspector } from "./token-examples.ts";

const typography = [
  "fontSize",
  "fontFamily",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
] as const;
const measurements = [
  "height",
  "borderTopLeftRadius",
  "paddingInlineStart",
  "paddingInlineEnd",
] as const;
type Style = Partial<
  Pick<
    CSSStyleDeclaration,
    (typeof typography)[number] | (typeof measurements)[number]
  >
>;
export function controlDifferences(
  actual: Style,
  reference: Style,
  measure: boolean,
) {
  const properties = measure ? [...typography, ...measurements] : typography;
  return properties
    .filter((key) => reference[key] && actual[key] !== reference[key])
    .map((property) => ({
      property,
      actual: actual[property],
      expected: reference[property],
    }));
}

function variantOf(item: Element) {
  if (item.matches("#notes [role=tab]")) return "caseTab";
  if (item.matches(".case-search input")) return "caseQuery";
  if (item.matches("[data-pin]")) return "pin";
  if (item.matches(".read-more")) return "readMore";
  if (item.matches(".dataset-tab")) return "datasetTab";
  if (item.matches('input[type="checkbox"]')) return "checkbox";
  if (item.matches(".citation")) return "citation";
  if (item.matches(".text-action")) return "text";
  if (!item.matches(".control")) return null;
  if (item.matches(".report-link")) return "report";
  if (item.matches(".cost")) return "cost";
  if (item.matches(".search-picker")) return "search";
  if (item.matches(".danger")) return "danger";
  if (item.matches(".compact.primary")) return "compactPrimary";
  if (item.matches(".compact")) return "compact";
  if (item.matches(".primary")) return "primary";
  return item.localName === "summary" ? "button" : item.localName;
}

export function auditControls(
  container: HTMLElement,
  samples: Record<string, HTMLElement>,
) {
  const differences: {
    name: string;
    variant: string;
    changes: ReturnType<typeof controlDifferences>;
  }[] = [];
  const unclassified = new Set<string>();
  let checked = 0,
    measured = 0;
  for (const item of document.querySelectorAll(
    "button,input:not([type=hidden],[type=file],[type=range]),select,summary",
  )) {
    if (
      container.contains(item) ||
      item.closest("#menu,.minimap-slot,.map,#star-targets") ||
      (item.closest(".graph-controls") && !item.matches(".control")) ||
      item.matches(".close,.chip:not(.citation),#more")
    )
      continue;
    const name = item.id
      ? "#" + item.id
      : [item.parentElement?.closest("[id]")?.id, item.localName]
          .filter(Boolean)
          .join(" › ");
    const variant = variantOf(item);
    if (!variant) {
      if (item.localName !== "summary") unclassified.add(name);
      continue;
    }
    const visible =
      !item.matches(":disabled,[aria-disabled=true]") &&
      !!item.getClientRects().length;
    checked++;
    if (visible) measured++;
    const actual = getComputedStyle(item);
    const sample = samples[variant];
    // A long amount can wrap beside a wide verdict. Measure its natural
    // height at the same width without copying the control's styles.
    if (visible && variant === "cost") {
      sample.textContent = item.textContent;
      sample.style.width = actual.width;
    }
    const changes = controlDifferences(
      actual,
      getComputedStyle(sample),
      visible,
    );
    if (changes.length) differences.push({ name, variant, changes });
  }
  return { differences, checked, measured, unclassified: [...unclassified] };
}

let page: ReturnType<typeof mount> | undefined;

export function clearTokens() {
  if (!page) return;
  void unmount(page);
  page = undefined;
}

export function renderTokens(
  container: HTMLElement,
  renderInspector: RenderInspector,
) {
  clearTokens();
  page = mount(DesignTokens, {
    target: container,
    props: { container, renderInspector, auditControls },
  });
  flushSync();
}
