import { routerModel } from "../adapters/openrouter/catalog.js";
import { displayTime } from "./time.js";
export function costRows({ events, cost, modelCost }, t = (key) => key) {
  let searches = 0,
    search = 0,
    reads = 0,
    images = 0,
    other = 0;
  for (const event of events) {
    const amount = event.cost ?? 0;
    if (event.type === "search") {
      searches++;
      search += amount;
    } else if (event.type === "source" && event.mime?.startsWith("image/"))
      images += amount;
    else if (
      event.type === "source" ||
      (event.type === "note" && event.actor === "reader")
    )
      reads += amount;
    else other += amount;
  }
  return [
    [
      "Model cost",
      modelCost ?? Math.max(0, (cost ?? 0) - search - reads - images - other),
    ],
    [t("Searches") + " (" + searches + ")", search],
    ["Source reads", reads],
    ...(images ? [["Images", images]] : []),
    ...(other ? [["Other", other]] : []),
  ];
}

export function showTooltip(trigger, panel) {
  if (trigger.hidden || !trigger.getClientRects().length) return;
  panel.showPopover();
  const box = trigger.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(panel).getPropertyValue("--space-2"));
  panel.style.left =
    Math.max(gap, Math.min(box.left, innerWidth - panel.offsetWidth - gap)) +
    "px";
  const below = box.bottom + gap,
    above = box.top - panel.offsetHeight - gap;
  const limit = innerHeight - panel.offsetHeight - gap;
  panel.style.top =
    Math.max(gap, below <= limit ? below : above >= gap ? above : limit) + "px";
}

export function costSummary(data, budget, money, t, locale) {
  const model =
    data.provider === "openrouter" ? routerModel(data.modelId) : undefined;
  const provider =
    data.provider === "openrouter"
      ? "OpenRouter"
      : data.provider === "chatgpt"
        ? "ChatGPT"
        : undefined;
  const name =
    model?.label ?? data.modelId ?? provider ?? t("Fictional airport");
  const config = [[t("Model"), name]];
  if (data.funding) {
    for (const [name, key] of [
      ["OpenRouter", "openrouter"],
      ["Exa", "exa"],
    ])
      config.push([
        name,
        t(data.funding[key] === "guest" ? "Guest" : "My credits"),
      ]);
  }
  if (provider) config.push([t("Provider"), provider]);
  if (data.searchProvider === "exa") config.push([t("Search"), "Exa"]);
  if (data.endPublishedDate)
    config.push([t("Published before"), displayTime(data.endPublishedDate)]);
  if (data.tokens != null)
    config.push([t("Tokens"), data.tokens.toLocaleString(locale)]);
  if (budget != null) config.push([t("Budget"), money(budget)]);
  const charges = costRows(data, t).map(([key, value]) => [
    t(key),
    money(value),
  ]);
  charges.push([t("Total"), money(data.cost ?? 0)]);
  const notes = data.uncertain ? [t("Charge unconfirmed")] : [];
  const rates = model
    ? [
        [t("Input"), money(model.input)],
        [t("Cached input"), money(model.cacheRead)],
        [t("Output"), money(model.output)],
      ]
    : [];
  return { config, charges, notes, rates, modelId: model?.id };
}

export function costPopover(trigger, panel) {
  function hide() {
    panel.hidePopover();
  }
  function show() {
    showTooltip(trigger, panel);
  }
  trigger.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") show();
  });
  trigger.addEventListener("focus", show);
  trigger.addEventListener("click", show);
  trigger.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch" && !panel.contains(event.relatedTarget))
      hide();
  });
  panel.addEventListener("pointerleave", hide);
  trigger.addEventListener("blur", hide);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && panel.matches(":popover-open")) {
        e.stopImmediatePropagation();
        hide();
      }
    },
    true,
  );
  document.addEventListener("pointerdown", (e) => {
    if (!trigger.contains(e.target) && !panel.contains(e.target)) hide();
  });
  window.addEventListener("resize", hide);
  function render({ config, charges, notes }) {
    function list(rows) {
      const dl = document.createElement("dl");
      for (const [label, value] of rows) {
        const dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = label;
        dd.textContent = value;
        dl.append(dt, dd);
      }
      return dl;
    }
    panel.replaceChildren(list(config), list(charges));
    for (const text of notes) {
      const note = document.createElement("small");
      note.textContent = text;
      panel.append(note);
    }
    if (panel.matches(":popover-open")) show();
  }
  return { render, hide };
}
