<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { homeState } from "./home-state.svelte.ts";
  let {
    provider,
    value = $bindable(""),
  }: { provider: "openrouter" | "exa"; value: string } = $props();
  const account = $derived(homeState.account);
  const pending = $derived(homeState.accountPending.includes(provider));
  const label = $derived(
    labels.t(provider === "exa" ? "Exa API key" : "OpenRouter API key"),
  );
</script>

<form
  id={provider + "-connect"}
  hidden={!account || account.connected[provider]}
  onsubmit={(event) => {
    event.preventDefault();
    if (pending) return;
    const key = value;
    value = "";
    void homeState.actions?.saveKey(provider, key);
  }}
>
  <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
    <input
      id={provider + "-key"}
      bind:value
      disabled={pending}
      type="password"
      required
      class="control compact flex-[1_1_10em] max-[380px]:basis-full"
      placeholder={label}
      aria-label={label}
      autocomplete="off"
    /><button
      class="control compact"
      id={"save-" + provider}
      disabled={pending}
    >
      {labels.t("Save key")}
    </button>
  </div>
</form>
<div
  id={provider + "-saved"}
  class="mt-2 flex flex-wrap items-center justify-between gap-2"
  hidden={!account?.connected[provider]}
>
  <label>
    <input
      type="checkbox"
      class="font-body text-[14px]/[1.4] accent-accent"
      id={provider + "-guest"}
      checked={homeState.useGuest[provider]}
      disabled={pending}
      onchange={(event) =>
        homeState.actions?.chooseFunding(provider, event.currentTarget.checked)}
    />
    {labels.t("Use guest credits")}
  </label><button
    class="control compact"
    id={"forget-" + provider}
    disabled={pending}
    onclick={() => homeState.actions?.saveKey(provider, null)}
  >
    {labels.t("Disconnect")}
  </button>
</div>
