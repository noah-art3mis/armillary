<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { onMount } from "svelte";
  import { homeState, funding } from "./home-state.svelte.ts";
  import Connections from "./Connections.svelte";
  import { icon } from "./icons.ts";
  import { models, search, type Row } from "./models.ts";
  import { defaultModel } from "../adapters/openrouter/catalog.ts";
  let settingsDialog: HTMLDialogElement;
  let privacyDialog: HTMLDialogElement;
  let connections = $state<ReturnType<typeof Connections>>();
  let modelDialog: HTMLDialogElement;
  let email = $state("");
  let keys = $state({ openrouter: "", exa: "" });
  const account = $derived(homeState.account);
  const t = $derived(homeState.t);
  const local = $derived(homeState.localKeys !== undefined);
  const fundingChoice = $derived(funding());
  const pausedForGuest = $derived(
    account &&
      !account.storageLow &&
      !account.usage.sponsored &&
      fundingChoice &&
      Object.values(fundingChoice).includes("guest"),
  );
  const guestLimit = $derived(
    account
      ? "$" +
          account.caseUsd.toFixed(2) +
          " " +
          t("per guest investigation") +
          " · " +
          account.dailyCases +
          " " +
          t("per day") +
          " · " +
          t("One at a time")
      : "",
  );
  const busy = (key: string) => homeState.accountPending.includes(key);
  onMount(() => {
    homeState.setup = () => connections?.setup();
    return () => {
      homeState.setup = undefined;
    };
  });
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

<svelte:window onfocus={() => homeState.actions?.focus()} />
<dialog
  id="settings"
  bind:this={settingsDialog}
  data-local={local ? "" : undefined}
  aria-labelledby={homeState.editingKey ? "key-title" : "settings-title"}
  class={[
    "m-auto rounded-xl border border-line bg-panel text-ink backdrop:bg-[#0007]",
    local
      ? [
          homeState.editingKey ? "w-[min(94vw,484px)]" : "w-[min(94vw,520px)]",
          "p-[clamp(20px,5vw,32px)] font-body text-[15px]/[1.5]",
        ]
      : "w-[min(440px,94vw)] p-6 max-[380px]:px-3",
  ]}
  onclose={() => {
    keys = { openrouter: "", exa: "" };
    homeState.actions?.closeSettings();
    connections?.overview();
  }}
>
  <h3
    id="settings-title"
    hidden={!!homeState.editingKey}
    class={[
      "pr-6",
      local &&
        "font-display text-[clamp(25px,5vw,30px)] leading-[1.16] font-medium tracking-[-0.025em]",
    ]}
  >
    {labels.t("Settings")}
  </h3>
  <button
    id="close-settings"
    class="close"
    aria-label={labels.t("Close settings")}
    onclick={() => settingsDialog.close()}
  ></button>
  <div id="local-connections">
    {#if homeState.api && local}
      <Connections
        bind:this={connections}
        api={homeState.api}
        dialog={() => settingsDialog}
      />
    {/if}
  </div>
  <div
    class="local-only mt-4 font-body text-[14px]/[1.45] text-muted"
    id="local-cost"
    hidden={!local}
  >
    <span id="cost-text">
      {labels.t(
        "Local checks use your OpenRouter and Exa credits. Free daily checks are only available in the hosted app.",
      )}
    </span>
    <button
      type="button"
      class="text-action underline-offset-[0.2em]"
      id="key-privacy"
      onclick={() => privacyDialog.showModal()}
      aria-haspopup="dialog"
    >
      {labels.t("Privacy")}
    </button>
  </div>
  <div
    id="settings-fields"
    class={[
      "font-body text-[14px]/[1.4] [&_p]:text-muted [&_p]:mt-1",
      local && "border-t border-line pt-5 mt-5 [&_label]:font-normal",
    ]}
    hidden={local && (!!homeState.editingKey || !homeState.visible)}
  >
    <h4
      class="local-only font-body font-semibold text-[17px]/[1.4]"
      hidden={!local}
    >
      {labels.t("New investigations")}
    </h4>
    <p
      id="guest-start"
      hidden={!account || !homeState.visible || !!pausedForGuest}
    >
      {labels.t(
        "Start with guest credits. You only need API keys to use your own credits.",
      )}
    </p>
    <section
      class={[
        "mt-3",
        local &&
          "flex flex-wrap items-center justify-between gap-3 max-[480px]:flex-col max-[480px]:items-stretch max-[480px]:gap-1",
      ]}
    >
      <strong hidden={local}>{labels.t("Model provider")}</strong>
      <label class="local-only" for="provider" hidden={!local}>
        {labels.t("Model")}
      </label>
      <p id="model-info" hidden={local}>
        {labels.t(
          "OpenRouter provides the AI model that analyzes the evidence.",
        )}
      </p>
      <button
        aria-describedby={local ? undefined : "model-info"}
        type="button"
        class={[
          "control [&_svg]:flex-none max-[380px]:px-2",
          local ? "m-0 w-auto max-w-full" : "w-full mt-2",
        ]}
        id="provider"
        hidden={!homeState.visible}
        value={model?.provider.id}
        data-model-id={model?.modelId}
        title={model
          ? $models.t("Choose model") + " · " + model.label
          : undefined}
        onclick={() => modelDialog.showModal()}
        aria-haspopup="dialog"
        aria-controls="models"
      >
        {@html icon("provider")}<span class="overflow-hidden text-ellipsis">
          {model?.label ?? ""}
        </span>
      </button>
      <p id="access" class="mx-0 wrap-anywhere" hidden={local}>
        {t(
          homeState.visible
            ? (model?.provider.reason ?? "")
            : (homeState.access ?? ""),
        )}
      </p>
      <form
        id="openrouter-connect"
        hidden={!account || account.connected.openrouter}
        onsubmit={(event) => {
          event.preventDefault();
          if (busy("openrouter")) return;
          const key = keys.openrouter;
          keys.openrouter = "";
          void homeState.actions?.saveKey("openrouter", key);
        }}
      >
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <input
            id="openrouter-key"
            bind:value={keys.openrouter}
            disabled={busy("openrouter")}
            type="password"
            required
            class="control compact flex-[1_1_10em] max-[380px]:basis-full"
            placeholder={labels.t("OpenRouter API key")}
            aria-label={labels.t("OpenRouter API key")}
            autocomplete="off"
          /><button
            class="control compact"
            id="save-openrouter"
            disabled={busy("openrouter")}
          >
            {labels.t("Save key")}
          </button>
        </div>
      </form>
      <div
        id="openrouter-saved"
        class="mt-2 flex flex-wrap items-center justify-between gap-2"
        hidden={!account?.connected.openrouter}
      >
        <label>
          <input
            type="checkbox"
            class="font-body text-[14px]/[1.4] accent-accent"
            id="openrouter-guest"
            checked={homeState.useGuest.openrouter}
            disabled={busy("openrouter")}
            onchange={(event) =>
              homeState.actions?.chooseFunding(
                "openrouter",
                event.currentTarget.checked,
              )}
          />
          {labels.t("Use guest credits")}
        </label><button
          class="control compact"
          id="forget-openrouter"
          disabled={busy("openrouter")}
          onclick={() => homeState.actions?.saveKey("openrouter", null)}
        >
          {labels.t("Disconnect")}
        </button>
      </div>
    </section>
    <section
      class="mt-4 border-t border-line pt-3"
      hidden={local || (!homeState.visible && !account)}
    >
      <strong>{labels.t("Search provider")}</strong>
      <p id="search-info">
        {labels.t("Exa searches the web for sources to check the claim.")}
      </p>
      <button
        aria-describedby="search-info"
        type="button"
        id="search-provider"
        hidden={!homeState.visible}
        value={engine?.provider.id}
        title={engine ? (engine.hint ?? searchTitle) : undefined}
        aria-label={engine ? searchTitle + " · " + engine.status : undefined}
        onclick={() => searchDialog.showModal()}
        class="control search-picker mt-2 w-full flex-none [&_svg]:flex-none [&_span]:inline-flex [&_span]:items-center [&_span]:gap-2"
        aria-haspopup="dialog"
        aria-controls="search-providers"
      >
        {@html icon(engine?.disabled ? "warning" : "search")}<span>
          {engine?.label ?? ""}
        </span>
      </button>
      <form
        id="exa-connect"
        hidden={!account || account.connected.exa}
        onsubmit={(event) => {
          event.preventDefault();
          if (busy("exa")) return;
          const key = keys.exa;
          keys.exa = "";
          void homeState.actions?.saveKey("exa", key);
        }}
      >
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <input
            id="exa-key"
            bind:value={keys.exa}
            disabled={busy("exa")}
            type="password"
            required
            class="control compact flex-[1_1_10em] max-[380px]:basis-full"
            placeholder={labels.t("Exa API key")}
            aria-label={labels.t("Exa API key")}
            autocomplete="off"
          /><button
            class="control compact"
            id="save-exa"
            disabled={busy("exa")}
          >
            {labels.t("Save key")}
          </button>
        </div>
      </form>
      <div
        id="exa-saved"
        class="mt-2 flex flex-wrap items-center justify-between gap-2"
        hidden={!account?.connected.exa}
      >
        <label>
          <input
            type="checkbox"
            class="font-body text-[14px]/[1.4] accent-accent"
            id="exa-guest"
            checked={homeState.useGuest.exa}
            disabled={busy("exa")}
            onchange={(event) =>
              homeState.actions?.chooseFunding(
                "exa",
                event.currentTarget.checked,
              )}
          />
          {labels.t("Use guest credits")}
        </label><button
          class="control compact"
          id="forget-exa"
          disabled={busy("exa")}
          onclick={() => homeState.actions?.saveKey("exa", null)}
        >
          {labels.t("Disconnect")}
        </button>
      </div>
    </section>
    <section
      id="budget-field"
      class={[
        "flex items-center justify-between",
        local
          ? "mt-3 flex-wrap gap-3 max-[480px]:flex-col max-[480px]:items-stretch max-[480px]:gap-1"
          : "mt-4 border-t border-line pt-3 gap-2",
      ]}
      hidden={!homeState.visible}
    >
      <label class="font-semibold" for="budget">
        {labels.t("Budget per investigation (USD)")}
      </label>
      <input
        class={[
          "control compact flex-none [appearance:textfield]",
          local ? "w-[8em] max-[480px]:w-full" : "w-[10ch]",
        ]}
        id="budget"
        aria-describedby={local ? "budget-help" : undefined}
        bind:value={homeState.budget}
        type="number"
        min="0"
        step="any"
        placeholder={t(local ? "e.g. 1.00" : "Optional")}
      />
    </section>
    <p class="local-only mt-3!" id="budget-help" hidden={!local}>
      {labels.t(
        "Leave blank for no local limit. The investigation pauses when reported costs reach this amount. The last request may exceed it.",
      )}
    </p>
    <p
      id="provider-message"
      role="status"
      class="not-empty:mt-3! not-empty:text-accent!"
    >
      {t(homeState.accountMessage)}
    </p>

    <section
      id="hosted-settings"
      class="mt-4 border-t border-line pt-3"
      hidden={!account}
    >
      <strong>{labels.t("Guest credits")}</strong>
      <p id="guest-limits">{guestLimit}</p>
      <p>{labels.t("People on the same network share the daily limit.")}</p>
      <p>
        {labels.t(
          "Your credit choice applies to new investigations. Saved cases keep their original setting.",
        )}
      </p>
    </section>
    <form
      id="email-form"
      class="mt-4 border-t border-line pt-3"
      hidden={!account?.accounts || !!account.email}
      onsubmit={(event) => {
        event.preventDefault();
        void homeState.actions?.signIn(email);
      }}
    >
      <label class="font-semibold" for="account-email">
        {labels.t("Sign in by email")}
      </label>
      <p>{labels.t("Guest cases and keys stay separate from your account.")}</p>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
        <input
          id="account-email"
          bind:value={email}
          type="email"
          required
          autocomplete="email"
          placeholder={labels.t("Email")}
          class="control compact flex-[1_1_10em] max-[380px]:basis-full"
        /><button
          class="control compact primary"
          id="send-link"
          disabled={busy("email")}
        >
          {labels.t("Send link")}
        </button>
      </div>
    </form>
    <div
      id="signed-in"
      class="mt-2 flex flex-wrap items-center justify-between gap-2"
      hidden={!account?.email}
    >
      <span id="account-name" class="wrap-anywhere">
        {account?.email ?? ""}
      </span><button
        class="control compact"
        id="sign-out"
        disabled={busy("sign-out")}
        onclick={() => homeState.actions?.signOut()}
      >
        {labels.t("Sign out")}
      </button>
    </div>
  </div>
  <p class="hint mx-0 mt-3 text-[13px] text-muted" hidden={local}>
    {labels.t(
      "Live checks send submitted material to the configured providers. The budget pauses work after costs are reported. A final call can take spending over budget.",
    )}
  </p>
</dialog>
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
<dialog
  id="privacy"
  bind:this={privacyDialog}
  class="m-auto w-[min(440px,94vw)] rounded-xl border border-line bg-panel p-6 text-ink backdrop:bg-[#0007] [&_p]:mt-3 [&_p]:font-body [&_p]:text-[14px]/[1.45]"
  aria-labelledby="privacy-title"
>
  <h3 id="privacy-title" class="pr-6">{labels.t("Privacy")}</h3>
  <button
    id="close-privacy"
    class="close"
    aria-label={labels.t("Close privacy notice")}
    onclick={() => privacyDialog.close()}
  ></button>
  <div id="local-privacy" hidden={!local}>
    <p>
      {labels.t(
        "Your keys, cases and uploads are stored unencrypted on this computer. Anyone with access to the library can read them.",
      )}
    </p>
    <p>
      {labels.t(
        "Verifying your OpenRouter key checks your account without running a model. Verifying your Exa key runs a search that may cost money.",
      )}
    </p>
  </div>
  <div id="guest-privacy" hidden={!account}>
    <p>
      {labels.t(
        "When you browse benchmark cases or compare a report, your browser downloads FACTCK.BR from GitHub and other datasets from Hugging Face. The host you download from sees your IP address. Your browser filters cases locally.",
      )}
    </p>
    <p>
      {labels.t(
        "We use a cookie for access and a daily hash of your IP address to limit guest use. Saved provider keys are encrypted on the server.",
      )}
    </p>
    <p>
      {labels.t(
        "The server stores your cases, uploads and captured pages. Service operators can access them. After 30 days of inactivity, Armillary deletes your guest investigations, uploads and saved keys. Data saved to an account is unaffected.",
      )}
    </p>
  </div>
  <p>
    {labels.t(
      "Live checks can send your text, files and evidence to OpenRouter and its model providers, and searches and URLs to Exa. Avoid sensitive material.",
    )}
  </p>
</dialog>
