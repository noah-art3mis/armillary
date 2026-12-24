<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { models, search, type Row } from "./models.ts";
  import { defaultModel } from "../adapters/openrouter/catalog.ts";
  let modelDialog: HTMLDialogElement;
  let searchDialog: HTMLDialogElement;
  const model = $derived($models.selected);
  const engine = $derived($search.selected);
  export function openModels() {
    modelDialog.showModal();
  }
  export function openSearch() {
    searchDialog.showModal();
  }
  const columns = [
    "intelligence",
    "input",
    "output",
    "cached",
    "example",
  ] as const;
  function choose(row: Row, picker: typeof models) {
    picker.select(row);
    (picker === models ? modelDialog : searchDialog).close();
  }
</script>

{#snippet option(row: Row, picker: typeof models, selected: Row | undefined)}
  <td class="text-left pl-0 py-2 pr-1 border-b border-line">
    <button
      type="button"
      class="control compact aria-pressed:border-accent aria-pressed:text-accent"
      data-provider={row.provider.id}
      aria-pressed={row === selected}
      disabled={row.disabled}
      onclick={() => choose(row, picker)}
    >
      {row.modelId === defaultModel ? "★ " : ""}{row.label}
    </button>
  </td>
{/snippet}

<dialog
  id="search-providers"
  bind:this={searchDialog}
  class="provider-picker w-[min(430px,94vw)] max-w-[94vw] wrap-anywhere rounded-(--radius-control) border border-line bg-panel text-ink p-5 max-[640px]:p-3"
  aria-labelledby="search-providers-title"
>
  <h3 class="mt-0 mb-3 pr-(--control-height)" id="search-providers-title">
    {labels.t("Choose a search provider")}
  </h3>
  <button
    type="button"
    class="close"
    aria-label={labels.t("Close")}
    onclick={() => searchDialog.close()}
  ></button>
  <table
    class="w-full border-collapse text-right font-mono text-[13px]/[1.5] [&_th]:font-body [&_th]:py-2 [&_th]:px-1 [&_th]:border-b [&_th]:border-line [&_td]:py-2 [&_td]:px-1 [&_td]:border-b [&_td]:border-line"
  >
    <thead>
      <tr>
        <th class="text-left pl-0 py-2 pr-1 border-b border-line">
          {labels.t("Search provider")}
        </th>
        <th>{labels.t("Status")}</th>
      </tr>
    </thead>
    <tbody>
      {#each $search.rows as row}
        <tr>
          {@render option(row, search, engine)}<td>
            {row.status}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <footer
    class="grid gap-1 mt-4 font-body text-[13px]/[1.5] text-muted"
    hidden={$search.rows.every((row) => row.provider.available)}
  >
    <p>{labels.t("Add an Exa key in Settings to enable web search.")}</p>
  </footer>
</dialog>
<dialog
  id="models"
  bind:this={modelDialog}
  class="provider-picker w-[min(740px,94vw)] max-w-[94vw] rounded-(--radius-control) border border-line bg-panel text-ink p-5 max-[640px]:p-3"
  aria-labelledby="models-title"
>
  <h3 class="mt-0 mb-3 pr-(--control-height)" id="models-title">
    {labels.t("Choose a model")}
  </h3>
  <button
    type="button"
    class="close"
    aria-label={labels.t("Close models")}
    onclick={() => modelDialog.close()}
  ></button>
  <table
    class="w-full border-collapse text-right font-mono text-[13px]/[1.5] [&_th]:font-body [&_th]:py-2 [&_th]:px-1 [&_th]:border-b [&_th]:border-line [&_td]:py-2 [&_td]:px-1 [&_td]:border-b [&_td]:border-line"
  >
    <thead class="max-[640px]:hidden">
      <tr>
        <th class="text-left pl-0 py-2 pr-1 border-b border-line">
          {labels.t("Model")}
        </th>
        <th>{labels.t("AA Index")}</th>
        <th>{labels.t("Input")}</th>
        <th>{labels.t("Output")}</th>
        <th>{labels.t("Cached")}</th>
        <th>{labels.t("Example")}</th>
      </tr>
    </thead>
    <tbody>
      {#each $models.rows as row}
        <tr
          class="max-[640px]:grid max-[640px]:grid-cols-[repeat(5,1fr)] [&_td]:max-[640px]:py-1 [&_td]:max-[640px]:px-0 [&_td]:max-[640px]:text-center [&_td]:max-[640px]:text-[12px] [&_td:first-child]:max-[640px]:col-span-full [&_td:first-child]:max-[640px]:text-left [&_td:first-child]:max-[640px]:border-0"
        >
          {@render option(row, models, model)}
          {#if row.modelId}
            {#each columns as key}
              <td
                class={[
                  "max-[640px]:before:capitalize max-[640px]:before:block max-[640px]:before:font-body max-[640px]:before:content-[attr(data-label)]",
                  key === "intelligence" && "text-accent font-semibold",
                ]}
                data-label={$models.t(
                  key === "intelligence"
                    ? "AA Index"
                    : key[0].toUpperCase() + key.slice(1),
                )}
              >
                {row[key]}
              </td>
            {/each}
          {:else}
            <td
              colspan="5"
              class="max-[640px]:col-span-full max-[640px]:text-left! max-[640px]:border-0!"
            >
              {row.provider.available ? row.label : $models.t("Unavailable")}
            </td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
  <footer class="grid gap-1 mt-4 font-body text-[13px]/[1.5] text-muted">
    <p>
      <a
        class="text-inherit underline"
        href="https://artificialanalysis.ai/models/"
        target="_blank"
        rel="noreferrer"
      >
        Artificial Analysis Intelligence Index v5.1
      </a>
      {labels.t("· Max reasoning · Higher is better")}
    </p>
    <p>{labels.t("OpenRouter · USD per million tokens · 22 Dec 2026")}</p>
    <p>
      {labels.t(
        "★ Recommended. The example uses 100,000 uncached input and 10,000 output tokens. Rates can vary by time and context length. Search costs extra.",
      )}
    </p>
  </footer>
</dialog>
