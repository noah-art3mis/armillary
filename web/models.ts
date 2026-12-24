import type { Translate } from "./panel-search.ts";
import { element as $ } from "./elements.ts";
import { icon } from "./icons.ts";
import { routerModels, defaultModel } from "../adapters/openrouter/catalog.ts";

export type Provider = {
  id: string;
  label: string;
  models?: string[];
  available: boolean;
  reason?: string;
};
type Row = {
  provider: Provider;
  label: string;
  hint?: string;
  disabled?: boolean;
  status?: string;
} & (
  | { modelId?: never }
  | {
      modelId: string;
      intelligence: number;
      input: string;
      output: string;
      cached: string;
      example: string;
    }
);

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
export function modelRows(providers: Provider[]) {
  return providers.flatMap<Row>((provider) =>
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

function installPicker<R extends Row>(
  button: HTMLButtonElement,
  rows: R[],
  title: string,
  renderDetails: (tr: HTMLTableRowElement, row: R) => void,
) {
  const dialog = $<HTMLDialogElement>(button.getAttribute("aria-controls")!);
  const body = dialog.querySelector("tbody")!;
  const selected = (row: R) =>
    row.provider.id === button.value && row.modelId === button.dataset.modelId;
  function select(row: R) {
    button.value = row.provider.id;
    if (row.modelId) button.dataset.modelId = row.modelId;
    else delete button.dataset.modelId;
    button.querySelector("span")!.textContent = row.label;
    const name = title + " · " + row.label;
    button.title = row.hint ?? name;
    if (row.status) {
      button.querySelector("svg")!.outerHTML = icon(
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
      choose.setAttribute("aria-pressed", String(selected(row)));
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
  dialog.querySelector<HTMLElement>(".close")!.onclick = () => dialog.close();
}

export function installChoices(
  providers: Provider[],
  searchProviders: Provider[],
  t: Translate = (key) => key,
) {
  installPicker(
    $<HTMLButtonElement>("provider"),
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
        ] as const) {
          const cell = tr.insertCell();
          cell.dataset.label =
            key === "intelligence"
              ? t("AA Index")
              : t(key[0].toUpperCase() + key.slice(1));
          cell.textContent = String(row[key]);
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
  const search = $<HTMLButtonElement>("search-provider");
  const setup = document.querySelector<HTMLElement>(
    "#search-providers footer",
  )!;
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
