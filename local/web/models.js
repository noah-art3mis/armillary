import { routerModels, defaultModel } from "../catalog.js";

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
            example: examplePrice.format(
              (input * 100_000 + output * 10_000) / 1_000_000,
            ),
          }))
      : [{ provider, label: provider.label }],
  );
}

export function installChoices(providers, searchProviders, t = (key) => key) {
  const button = document.getElementById("provider");
  const search = document.getElementById("search-provider");
  const dialog = document.getElementById("models");
  const body = dialog.querySelector("tbody");
  const rows = modelRows(providers);
  function select(row) {
    button.value = row.provider.id;
    if (row.modelId) button.dataset.modelId = row.modelId;
    else delete button.dataset.modelId;
    button.querySelector("span").textContent = row.label;
    button.title = t("Choose model") + " · " + row.label;
  }
  select(
    rows.find(
      (r) =>
        r.provider.id === button.value && r.modelId === button.dataset.modelId,
    ) ??
      rows.find((r) => r.provider.available) ??
      rows[0],
  );
  search.replaceChildren(
    ...searchProviders.map(
      (p) => new Option(p.label + (p.available ? "" : " ⚠"), p.id),
    ),
  );
  search.title = searchProviders.find((p) => p.id === search.value)?.available
    ? t("Search provider")
    : t("Set ARMILLARY_EXA_API_KEY on the local server to enable web search.");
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
      choose.setAttribute(
        "aria-pressed",
        row.provider.id === button.value &&
          row.modelId === button.dataset.modelId,
      );
      choose.onclick = () => {
        select(row);
        dialog.close();
        button.dispatchEvent(new Event("change"));
      };
      tr.insertCell().append(choose);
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
    }
    dialog.showModal();
  };
  dialog.querySelector(".close").onclick = () => dialog.close();
}
