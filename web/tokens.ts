import type { RenderInspector } from "./token-examples.ts";
import { caseTab, caseQuery } from "./sheet-controls.ts";
import { icon } from "./icons.ts";
import { buttonExamples, tokenExamples } from "./token-examples.ts";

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

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string | null,
  className?: string,
) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function sample<K extends "button" | "input" | "select">(
  tag: K,
  label: string,
  classes?: string,
): HTMLElementTagNameMap[K];
function sample(
  tag: "button" | "input" | "select",
  label: string,
  classes?: string,
) {
  const item = element(tag, null, classes);
  if (item instanceof HTMLInputElement) {
    item.placeholder = label;
    item.setAttribute("aria-label", label);
  } else if (item instanceof HTMLSelectElement) {
    item.append(element("option", label));
    item.setAttribute("aria-label", "Example provider");
  } else {
    item.type = "button";
    item.textContent = label;
  }
  return item;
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

function audit(
  container: HTMLElement,
  samples: Record<string, HTMLElement>,
  result: HTMLElement,
) {
  const differences = element("ul");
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
    if (!changes.length) continue;
    const row = element("li");
    row.append(element("code", name + " · " + variant));
    for (const { property, actual, expected } of changes)
      row.append(element("p", property + " · " + actual + " → " + expected));
    differences.append(row);
  }
  const status = element(
    "strong",
    differences.childElementCount + " mismatched · " + checked + " checked",
  );
  result.replaceChildren(
    status,
    element(
      "p",
      "Compared typography for mounted controls and dimensions for " +
        measured +
        " visible, enabled controls. Open a case first to include its controls.",
    ),
  );
  if (differences.childElementCount) result.append(differences);
  if (unclassified.size) {
    const more = element("details");
    more.append(
      element(
        "summary",
        "Review controls without a shared style (" + unclassified.size + ")",
      ),
    );
    for (const name of unclassified) more.append(element("code", name));
    result.append(more);
  }
}

export function renderTokens(
  container: HTMLElement,
  renderInspector: RenderInspector,
) {
  const section = (title: string, cls: string) => {
    const group = element("section", null, cls);
    group.append(element("h3", title));
    container.append(group);
    return group;
  };
  const style = getComputedStyle(container);
  const value = (token: string) => style.getPropertyValue(token).trim();
  container.replaceChildren(element("h2", "Design tokens"));
  const check = section("Style check", "token-audit");
  const result = element("div");
  result.setAttribute("role", "status");
  const refresh = sample("button", "Check again", "control compact");
  check.append(refresh, result);
  const controls = section("Controls", "token-controls");
  const checkbox = sample("input", "Use guest credits");
  checkbox.type = "checkbox";
  checkbox.checked = true;
  const pin = sample("button", "", "control compact");
  pin.dataset.pin = "";
  pin.setAttribute("aria-label", "Pin");
  pin.innerHTML = icon("pin");
  const samples = {
    pin,
    caseTab: sample("button", "Nodes", caseTab),
    caseQuery: sample("input", "Search this case", caseQuery),
    readMore: sample("button", "Read more", "read-more"),
    datasetTab: sample("button", "AVeriTeC", "dataset-tab"),
    checkbox,
    primary: sample("button", "Submit", "control primary"),
    compactPrimary: sample("button", "Send", "control compact primary"),
    report: sample(
      "button",
      "Open report",
      "control compact primary report-link",
    ),
    danger: sample("button", "Delete", "control danger"),
    cost: sample("button", "$0.00", "control compact cost"),
    text: sample("button", "Pin", "text-action"),
    search: sample("button", "", "control search-picker"),
    button: sample("button", "Add files", "control"),
    input: sample("input", "Budget in USD", "control"),
    select: sample("select", "OpenRouter", "control"),
    compact: sample("button", "Replay", "control compact"),
    citation: sample("button", "1", "citation"),
  };
  const unavailable = sample("button", "Resume", "control");
  unavailable.disabled = true;
  const active = sample("button", "Selected", "control compact");
  active.setAttribute("aria-pressed", "true");
  active.onclick = () =>
    active.setAttribute(
      "aria-pressed",
      String(active.getAttribute("aria-pressed") !== "true"),
    );
  for (const [token, items] of [
    [
      "--control-height",
      [samples.primary, samples.button, samples.danger, unavailable],
    ],
    ["--control-height", [samples.input, samples.select, samples.search]],
    ["--control-height", [samples.datasetTab]],
    ["--a", [samples.caseTab, samples.caseQuery, samples.readMore]],
    [
      "--compact-height",
      [samples.compact, samples.cost, samples.pin, active, samples.text],
    ],
    ["--a", [samples.checkbox, element("span", "Use guest credits")]],
    ["--chip-height", [samples.citation, element("span", "Flight log")]],
  ] as const) {
    const row = element("div");
    row.append(element("code", token + " · " + value(token)), ...items);
    controls.append(row);
  }
  const select = element("label", null, "select-field");
  samples.select.replaceWith(select);
  select.append(samples.select);
  samples.search.insertAdjacentHTML("afterbegin", icon("search"));
  samples.search.append(element("span", "Exa"));
  buttonExamples(controls, sample, samples);
  tokenExamples(section, renderInspector);
  const colors = section("Palette", "token-colors");
  for (const [token, name] of [
    ["--paper", "Canvas"],
    ["--panel", "Surface"],
    ["--ink", "Text"],
    ["--muted", "Secondary text"],
    ["--a", "Accent"],
    ["--line", "Border"],
    ["--grid", "Graph grid"],
  ]) {
    const swatch = element("div");
    const paint = element("span");
    paint.style.backgroundColor = "var(" + token + ")";
    swatch.append(paint, element("strong", name), element("code", token));
    colors.append(swatch);
    swatch.append(element("code", getComputedStyle(paint).backgroundColor));
  }
  const type = section("Typography", "token-type");
  for (const [token, tag, text] of [
    ["--font-display", "h3", "Did the airport close?"],
    ["--font-body", "p", "One cargo flight departed at noon."],
    ["--font-mono", "small", "Flight NB24 · 12 May"],
  ] as const) {
    const row = element("div"),
      example = element(tag, text);
    row.append(example);
    type.append(row);
    const computed = getComputedStyle(example);
    row.append(
      element(
        "code",
        token + " · " + computed.fontFamily + " · " + computed.fontSize,
      ),
    );
  }
  const space = section("Spacing and corners", "token-space");
  for (const token of [
    "--space-1",
    "--space-2",
    "--space-3",
    "--space-4",
    "--space-5",
    "--space-6",
    "--radius-control",
  ] as const) {
    const row = element("div"),
      bar = element("span");
    if (token === "--radius-control")
      bar.style.borderRadius = "var(" + token + ")";
    else bar.style.inlineSize = "var(" + token + ")";
    row.append(element("code", token), bar, element("code", value(token)));
    space.append(row);
  }
  const checkControls = () => audit(container, samples, result);
  refresh.onclick = checkControls;
  checkControls();
}
