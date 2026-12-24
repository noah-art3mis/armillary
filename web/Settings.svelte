<script lang="ts">
  import { flushSync } from "svelte";
  import { icon } from "./icons.ts";
  import { models, search, type Row } from "./models.ts";
  import { defaultModel } from "../adapters/openrouter/catalog.ts";
  let modelButton: HTMLButtonElement;
  let searchButton: HTMLButtonElement;
  let modelDialog: HTMLDialogElement;
  let searchDialog: HTMLDialogElement;
  const model = $derived($models.selected);
  const engine = $derived($search.selected);
  const searchTitle = $derived(
    $search.t("Search provider") + " · " + engine?.label,
  );
  const columns = [
    "intelligence",
    "input",
    "output",
    "cached",
    "example",
  ] as const;
  function choose(row: Row, picker: typeof models) {
    const [dialog, button] =
      picker === models
        ? ([modelDialog, modelButton] as const)
        : ([searchDialog, searchButton] as const);
    flushSync(() => picker.select(row));
    dialog.close();
    button.dispatchEvent(new Event("change"));
  }
</script>

{#snippet option(row: Row, picker: typeof models, selected: Row | undefined)}
  <td class="text-left pl-0">
    <button
      type="button"
      class="control compact"
      data-provider={row.provider.id}
      aria-pressed={row === selected}
      disabled={row.disabled}
      onclick={() => choose(row, picker)}
    >
      {row.modelId === defaultModel ? "★ " : ""}{row.label}
    </button>
  </td>
{/snippet}

<dialog id="settings" aria-labelledby="settings-title">
  <h3 id="settings-title">Settings</h3>
  <button id="close-settings" class="close" aria-label="Close settings"
  ></button>
  <div id="local-connections"></div>
  <div class="local-only" id="local-cost">
    <span id="cost-text">
      Local checks use your OpenRouter and Exa credits. Free daily checks are
      only available in the hosted app.
    </span>
    <button
      type="button"
      class="text-action"
      id="key-privacy"
      aria-haspopup="dialog"
    >
      Privacy
    </button>
  </div>
  <div id="settings-fields" class="font-body text-[14px]/[1.4]">
    <h4 class="local-only">New investigations</h4>
    <p id="guest-start">
      Start with guest credits. You only need API keys to use your own credits.
    </p>
    <section class="mt-3">
      <strong>Model provider</strong>
      <label class="local-only" for="provider">Model</label>
      <p id="model-info">
        OpenRouter provides the AI model that analyzes the evidence.
      </p>
      <button
        aria-describedby="model-info"
        type="button"
        class="control"
        id="provider"
        bind:this={modelButton}
        value={model?.provider.id}
        data-model-id={model?.modelId}
        title={model
          ? $models.t("Choose model") + " · " + model.label
          : undefined}
        onclick={() => modelDialog.showModal()}
        aria-haspopup="dialog"
        aria-controls="models"
      >
        {@html icon("provider")}<span>{model?.label ?? ""}</span>
      </button>
      <p id="access"></p>
      <form id="openrouter-connect" hidden>
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <input
            id="openrouter-key"
            type="password"
            required
            class="control compact"
            placeholder="OpenRouter API key"
            aria-label="OpenRouter API key"
            autocomplete="off"
          /><button class="control compact" id="save-openrouter">
            Save key
          </button>
        </div>
      </form>
      <div
        id="openrouter-saved"
        class="mt-2 flex flex-wrap items-center justify-between gap-2"
        hidden
      >
        <label>
          <input type="checkbox" id="openrouter-guest" /> Use guest credits
        </label><button class="control compact" id="forget-openrouter">
          Disconnect
        </button>
      </div>
    </section>
    <section class="mt-4 border-t border-line pt-3">
      <strong>Search provider</strong>
      <p id="search-info">
        Exa searches the web for sources to check the claim.
      </p>
      <button
        aria-describedby="search-info"
        type="button"
        id="search-provider"
        bind:this={searchButton}
        value={engine?.provider.id}
        title={engine ? (engine.hint ?? searchTitle) : undefined}
        aria-label={engine ? searchTitle + " · " + engine.status : undefined}
        onclick={() => searchDialog.showModal()}
        class="control search-picker"
        aria-haspopup="dialog"
        aria-controls="search-providers"
      >
        {@html icon(engine?.disabled ? "warning" : "search")}<span>
          {engine?.label ?? ""}
        </span>
      </button>
      <form id="exa-connect" hidden>
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <input
            id="exa-key"
            type="password"
            required
            class="control compact"
            placeholder="Exa API key"
            aria-label="Exa API key"
            autocomplete="off"
          /><button class="control compact" id="save-exa">Save key</button>
        </div>
      </form>
      <div
        id="exa-saved"
        class="mt-2 flex flex-wrap items-center justify-between gap-2"
        hidden
      >
        <label>
          <input type="checkbox" id="exa-guest" /> Use guest credits
        </label><button class="control compact" id="forget-exa">
          Disconnect
        </button>
      </div>
    </section>
    <section id="budget-field" class="mt-4 border-t border-line pt-3">
      <label class="font-semibold" for="budget">
        Budget per investigation (USD)
      </label>
      <input
        class="control compact"
        id="budget"
        type="number"
        min="0"
        step="any"
        placeholder="Optional"
      />
    </section>
    <p class="local-only" id="budget-help">
      Leave blank for no local limit. The investigation pauses when reported
      costs reach this amount. The last request may exceed it.
    </p>
    <p id="provider-message" role="status"></p>

    <section id="hosted-settings" class="mt-4 border-t border-line pt-3" hidden>
      <strong>Guest credits</strong>
      <p id="guest-limits"></p>
      <p>People on the same network share the daily limit.</p>
      <p>
        Your credit choice applies to new investigations. Saved cases keep their
        original setting.
      </p>
    </section>
    <form id="email-form" class="mt-4 border-t border-line pt-3" hidden>
      <label class="font-semibold" for="account-email">Sign in by email</label>
      <p>Guest cases and keys stay separate from your account.</p>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
        <input
          id="account-email"
          type="email"
          required
          autocomplete="email"
          placeholder="Email"
          class="control compact"
        /><button class="control compact primary" id="send-link">
          Send link
        </button>
      </div>
    </form>
    <div
      id="signed-in"
      class="mt-2 flex flex-wrap items-center justify-between gap-2"
      hidden
    >
      <span id="account-name" class="wrap-anywhere"></span><button
        class="control compact"
        id="sign-out"
      >
        Sign out
      </button>
    </div>
  </div>
  <p class="hint text-muted">
    Live checks send submitted material to the configured providers. The budget
    pauses work after costs are reported. A final call can take spending over
    budget.
  </p>
</dialog>
<dialog
  id="search-providers"
  bind:this={searchDialog}
  class="provider-picker w-[min(430px,94vw)] max-w-[94vw] wrap-anywhere rounded-(--radius-control) border border-line bg-panel text-ink"
  aria-labelledby="search-providers-title"
>
  <h3 class="mt-0 mb-3 pr-(--control-height)" id="search-providers-title">
    Choose a search provider
  </h3>
  <button
    type="button"
    class="close"
    aria-label="Close"
    onclick={() => searchDialog.close()}
  ></button>
  <table class="w-full border-collapse text-right font-mono text-[13px]/[1.5]">
    <thead>
      <tr>
        <th class="text-left pl-0">Search provider</th>
        <th>Status</th>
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
    <p>Add an Exa key in Settings to enable web search.</p>
  </footer>
</dialog>
<dialog
  id="models"
  bind:this={modelDialog}
  class="provider-picker w-[min(740px,94vw)] max-w-[94vw] rounded-(--radius-control) border border-line bg-panel text-ink"
  aria-labelledby="models-title"
>
  <h3 class="mt-0 mb-3 pr-(--control-height)" id="models-title">
    Choose a model
  </h3>
  <button
    type="button"
    class="close"
    aria-label="Close models"
    onclick={() => modelDialog.close()}
  ></button>
  <table class="w-full border-collapse text-right font-mono text-[13px]/[1.5]">
    <thead>
      <tr>
        <th class="text-left pl-0">Model</th>
        <th>AA Index</th>
        <th>Input</th>
        <th>Output</th>
        <th>Cached</th>
        <th>Example</th>
      </tr>
    </thead>
    <tbody>
      {#each $models.rows as row}
        <tr>
          {@render option(row, models, model)}
          {#if row.modelId}
            {#each columns as key}
              <td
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
            <td colspan="5">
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
      · Max reasoning · Higher is better
    </p>
    <p>OpenRouter · USD per million tokens · 22 Dec 2026</p>
    <p>
      ★ Recommended. The example uses 100,000 uncached input and 10,000 output
      tokens. Rates can vary by time and context length. Search costs extra.
    </p>
  </footer>
</dialog>
<dialog
  id="privacy"
  class="[&_p]:mt-3 [&_p]:font-body [&_p]:text-[14px]/[1.45]"
  aria-labelledby="privacy-title"
>
  <h3 id="privacy-title">Privacy</h3>
  <button id="close-privacy" class="close" aria-label="Close privacy notice"
  ></button>
  <div id="local-privacy" hidden>
    <p>
      Your keys, cases and uploads are stored unencrypted on this computer.
      Anyone with access to the library can read them.
    </p>
    <p>
      Verifying your OpenRouter key checks your account without running a model.
      Verifying your Exa key runs a search that may cost money.
    </p>
  </div>
  <div id="guest-privacy" hidden>
    <p>When you browse benchmark cases or compare a report, your browser downloads the dataset from Hugging Face. Hugging Face sees your IP address. Your browser filters the cases locally.</p>
    <p>
      We use a cookie for access and a daily hash of your IP address to limit
      guest use. Saved provider keys are encrypted on the server.
    </p>
    <p>
      The server stores your cases, uploads and captured pages. Service
      operators can access them. After 30 days of inactivity, Armillary deletes
      your guest investigations, uploads and saved keys. Data saved to an
      account is unaffected.
    </p>
  </div>
  <p>
    Live checks can send your text, files and evidence to OpenRouter and its
    model providers, and searches and URLs to Exa. Avoid sensitive material.
  </p>
</dialog>
