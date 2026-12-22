import { buttonExamples, tokenExamples } from "./token-examples.js";
const typography = ["fontSize", "fontFamily", "fontWeight", "lineHeight"];
const measurements = [
  "height",
  "borderTopLeftRadius",
  "paddingInlineStart",
  "paddingInlineEnd",
];
export function controlDifferences(actual, reference, measure) {
  const properties = measure ? [...typography, ...measurements] : typography;
  return properties
    .filter((key) => reference[key] && actual[key] !== reference[key])
    .map((property) => ({
      property,
      actual: actual[property],
      expected: reference[property],
    }));
}

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function sample(tag, label, classes) {
  const item = element(tag, null, classes);
  if (tag === "input") {
    item.placeholder = label;
    item.setAttribute("aria-label", label);
  } else if (tag === "select") {
    item.append(element("option", label), element("option", "ChatGPT"));
    item.setAttribute("aria-label", "Example provider");
  } else {
    item.type = "button";
    item.textContent = label;
  }
  return item;
}

function audit(container, samples, result) {
  const differences = element("ul");
  const unclassified = new Set();
  let checked = 0,
    measured = 0;
  for (const item of document.querySelectorAll(
    "button,input:not([type=hidden],[type=file],[type=range]),select,summary",
  )) {
    if (
      container.contains(item) ||
      item.closest(
        "#menu,.graph-controls,.minimap-slot,.node-order,#node-index,.map",
      ) ||
      item.matches(".close,.chip:not(.citation),#more")
    )
      continue;
    const name = item.id
      ? "#" + item.id
      : [item.parentElement?.closest("[id]")?.id, item.localName]
          .filter(Boolean)
          .join(" › ");
    const variant = item.matches(".citation")
      ? "citation"
      : item.matches(".control.compact")
        ? "compact"
        : item.matches(".control.primary")
          ? "primary"
          : item.matches(".control")
            ? item.localName === "summary"
              ? "button"
              : item.localName
            : null;
    if (!variant) {
      if (item.localName !== "summary") unclassified.add(name);
      continue;
    }
    const visible =
      !item.matches(":disabled,[aria-disabled=true]") &&
      !!item.getClientRects().length;
    checked++;
    if (visible) measured++;
    const changes = controlDifferences(
      getComputedStyle(item),
      getComputedStyle(samples[variant]),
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

export function renderTokens(container, renderInspector) {
  const section = (title, cls) => {
    const group = element("section", null, cls);
    group.append(element("h3", title));
    container.append(group);
    return group;
  };
  const style = getComputedStyle(container);
  const value = (token) => style.getPropertyValue(token).trim();
  container.replaceChildren(element("h2", "Design tokens"));
  const check = section("Style check", "token-audit");
  const result = element("div");
  result.setAttribute("role", "status");
  const refresh = sample("button", "Check again", "control compact");
  check.append(refresh, result);
  const controls = section("Controls", "token-controls");
  const samples = {
    primary: sample("button", "Submit", "control primary"),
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
    ["--control-height", [samples.primary, samples.button, unavailable]],
    ["--control-height", [samples.input, samples.select]],
    ["--compact-height", [samples.compact, active]],
    ["--chip-height", [samples.citation, element("span", "Flight log")]],
  ]) {
    const row = element("div");
    row.append(element("code", token + " · " + value(token)), ...items);
    controls.append(row);
  }
  const select = element("label", null, "select-field");
  samples.select.replaceWith(select);
  select.append(samples.select);
  buttonExamples(controls, sample);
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
  ]) {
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
  ]) {
    const row = element("div"),
      bar = element("span");
    if (token === "--radius-control")
      bar.style.borderRadius = "var(" + token + ")";
    else bar.style.inlineSize = "var(" + token + ")";
    row.append(element("code", token), bar, element("code", value(token)));
    space.append(row);
  }
  refresh.onclick = () => audit(container, samples, result);
  refresh.onclick();
}
