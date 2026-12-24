import type { Translate } from "./panel-search.ts";
import { writable } from "svelte/store";
import { routerModels } from "../adapters/openrouter/catalog.ts";

export type Provider = {
  id: string;
  label: string;
  models?: string[];
  available: boolean;
  reason?: string;
};
export type Row = {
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

type Picker = { rows: Row[]; selected?: Row; t: Translate };
function picker() {
  const state = writable<Picker>({ rows: [], t: (key) => key });
  function populate(rows: Row[], t: Translate) {
    state.update(({ selected }) => ({
      rows,
      t,
      selected:
        rows.find(
          (row) =>
            row.provider.id === selected?.provider.id &&
            row.modelId === selected.modelId,
        ) ??
        rows.find((row) => row.provider.available) ??
        rows[0],
    }));
  }
  return {
    subscribe: state.subscribe,
    populate,
    select: (selected: Row) =>
      state.update((state) => ({ ...state, selected })),
  };
}

export const models = picker();
export const search = picker();

export function installChoices(
  providers: Provider[],
  searchProviders: Provider[],
  t: Translate,
) {
  models.populate(modelRows(providers), t);
  search.populate(
    searchProviders.map((provider) => ({
      provider,
      label: provider.label,
      disabled: !provider.available,
      status: provider.available ? t("Available") : t("Unavailable"),
      hint: provider.available
        ? undefined
        : t("Add an Exa key in Settings to enable web search."),
    })),
    t,
  );
}
