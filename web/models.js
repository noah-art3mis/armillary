import { icon } from "./icons.ts";
import {
  routerModel,
  routerModels,
  defaultModel,
} from "../adapters/openrouter/catalog.ts";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 3,
});
const examplePrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
  roundingMode: "trunc",
});
// Match the model picker's example of 100,000 uncached input and 10,000 output tokens.
function exampleCost({ input, output }) {
  return (input * 100_000 + output * 10_000) / 1_000_000;
}

export function budgetPreview(id, amount, t, locale) {
  const model = routerModel(id);
  if (!model || amount < 0 || !Number.isFinite(amount)) return "";
  const scale = amount / exampleCost(model);
  const tokens = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });
  const price = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumSignificantDigits: 6,
  });
  return t(
    "{amount} buys about {input} uncached input and {output} output tokens (10:1 ratio). Search costs extra.",
  )
    .replace("{amount}", price.format(amount))
    .replace("{input}", tokens.format(100_000 * scale))
    .replace("{output}", tokens.format(10_000 * scale));
}

export function modelRows(providers) {
  return providers.flatMap((provider) =>
    provider.id === "openrouter"
      ? routerModels
          .filter((m) => !provider.models || provider.models.includes(m.id))
          .map(({ id, label, intelligence, input, output, cacheRead }) => ({
            provider,
            modelId: id,
            intelligence,
            label,
            input: usd.format(input),
            output: usd.format(output),
            cached: usd.format(cacheRead),
            example: examplePrice.format(exampleCost({ input, output })),
          }))
      : [{ provider, label: provider.label }],
  );
}

function installPicker(button, rows, title, renderDetails) {
  const dialog = document.getElementById(button.getAttribute("aria-controls"));
  const body = dialog.querySelector("tbody");
  const selected = (row) =>
    row.provider.id === button.value && row.modelId === button.dataset.modelId;
  function select(row) {
    button.value = row.provider.id;
    if (row.modelId) button.dataset.modelId = row.modelId;
    else delete button.dataset.modelId;
    button.querySelector("span").textContent = row.label;
    const name = title + " · " + row.label;
    button.title = row.hint ?? name;
    if (row.status) {
      button.querySelector("svg").outerHTML = icon(
        row.disabled ? "warning" : "search",
      );
      button.setAttribute("aria-label", name + " · " + row.status);
    }
  }
  select(
    rows.find(selected) ?? rows.find((r) => r.provider.available) ?? rows[0],
  );
  button.onclick = () => {
    body.replaceChildren();
    for (const row of rows) {
      const tr = body.insertRow();
      const choose = document.createElement("button");
      choose.type = "button";
      choose.className = "control compact";
      choose.dataset.provider = row.provider.id;
      choose.textContent =
        (row.modelId === defaultModel ? "★ " : "") + row.label;
      choose.disabled = !!row.disabled;
      choose.setAttribute("aria-pressed", selected(row));
      choose.onclick = () => {
        select(row);
        dialog.close();
        button.dispatchEvent(new Event("change"));
      };
      tr.insertCell().append(choose);
      renderDetails(tr, row);
    }
    dialog.showModal();
  };
  dialog.querySelector(".close").onclick = () => dialog.close();
}

export function installChoices(providers, searchProviders, t = (key) => key) {
  installPicker(
    document.getElementById("provider"),
    modelRows(providers),
    t("Choose model"),
    (tr, row) => {
      if (row.modelId) {
        for (const key of [
          "intelligence",
          "input",
          "output",
          "cached",
          "example",
        ]) {
          const cell = tr.insertCell();
          cell.dataset.label =
            key === "intelligence"
              ? t("AA Index")
              : t(key[0].toUpperCase() + key.slice(1));
          cell.textContent = row[key];
        }
      } else {
        const cell = tr.insertCell();
        cell.colSpan = 5;
        cell.textContent = row.provider.available
          ? row.label
          : t("Unavailable");
      }
    },
  );
  const search = document.getElementById("search-provider");
  const setup = document.querySelector("#search-providers footer");
  setup.hidden = searchProviders.every((p) => p.available);
  const rows = searchProviders.map((provider) => ({
    provider,
    label: provider.label,
    disabled: !provider.available,
    status: provider.available ? t("Available") : t("Unavailable"),
    hint: provider.available ? undefined : setup.textContent.trim(),
  }));
  installPicker(search, rows, t("Search provider"), (tr, row) => {
    tr.insertCell().textContent = row.status;
  });
}
