<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { onMount } from "svelte";
  import { homeState, funding } from "./home-state.svelte.ts";
  import Connections from "./Connections.svelte";
  import { icon } from "./icons.ts";
  import ProviderKey from "./ProviderKey.svelte";
  import AccountSettings from "./AccountSettings.svelte";
  import Privacy from "./Privacy.svelte";
  import ProviderChoices from "./ProviderChoices.svelte";
  import { models, search } from "./models.ts";
  let choices: ProviderChoices;
  let privacy: Privacy;
  let settingsDialog: HTMLDialogElement;
  let connections = $state<ReturnType<typeof Connections>>();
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
  onMount(() => {
    homeState.setup = () => connections?.setup();
    return () => {
      homeState.setup = undefined;
    };
  });
  const model = $derived($models.selected);
  const engine = $derived($search.selected);
  const searchTitle = $derived(
    $search.t("Search provider") + " · " + engine?.label,
  );
</script>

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
      onclick={() => privacy.open()}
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
        onclick={() => choices.openModels()}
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
      <ProviderKey provider="openrouter" bind:value={keys.openrouter} />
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
        onclick={() => choices.openSearch()}
        class="control search-picker mt-2 w-full flex-none [&_svg]:flex-none [&_span]:inline-flex [&_span]:items-center [&_span]:gap-2"
        aria-haspopup="dialog"
        aria-controls="search-providers"
      >
        {@html icon(engine?.disabled ? "warning" : "search")}<span>
          {engine?.label ?? ""}
        </span>
      </button>
      <ProviderKey provider="exa" bind:value={keys.exa} />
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

    <AccountSettings />
  </div>
  <p class="hint mx-0 mt-3 text-[13px] text-muted" hidden={local}>
    {labels.t(
      "Live checks send submitted material to the configured providers. The budget pauses work after costs are reported. A final call can take spending over budget.",
    )}
  </p>
</dialog>
<ProviderChoices bind:this={choices} /><Privacy bind:this={privacy} />
