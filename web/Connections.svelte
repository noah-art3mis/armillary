<script lang="ts">
  import { flushSync, onMount, tick } from "svelte";
  import { icon } from "./icons.ts";
  import type { Configuration, HomeSession } from "./home.ts";

  const services = {
    openrouter: {
      name: "OpenRouter",
      purpose: "AI model · Required",
      title: "Connect OpenRouter",
      description:
        "Armillary uses your OpenRouter credits to check claims. Submitted material is sent to OpenRouter and your chosen model provider.",
      url: "https://openrouter.ai/settings/keys",
      icon: "provider",
    },
    exa: {
      name: "Exa",
      purpose: "Web search · Required",
      title: "Connect Exa",
      description:
        "Exa searches the web for evidence. Queries and fallback URLs are sent to Exa. Verifying your key runs a search that may cost money.",
      url: "https://dashboard.exa.ai/api-keys",
      icon: "search",
    },
  };
  type Service = keyof typeof services;
  type Keys = NonNullable<Configuration["localKeys"]>;
  let {
    dialog,
    api,
    changed,
  }: {
    dialog: HTMLDialogElement;
    api: HomeSession["api"];
    changed: () => void;
  } = $props();
  let keys = $state<Keys>();
  let t = $state<HomeSession["t"]>((key) => key);
  let editing = $state<Service>();
  let first = $state(false);
  let pending = $state<AbortController>();
  let error = $state("");
  let input = $state<HTMLInputElement>();
  const service = $derived(editing ? services[editing] : undefined);
  const rows = (Object.keys(services) as Service[]).map((id) => ({
    id,
    ...services[id],
  }));
  let previous: string | undefined;

  export function update(status: Keys, translate: HomeSession["t"]) {
    keys = status;
    t = (key) => translate(key);
    dialog.dataset.local = "";
    dialog
      .querySelector("#budget")
      ?.setAttribute("aria-describedby", "budget-preview budget-help");
    dialog.querySelector("#provider")?.removeAttribute("aria-describedby");
  }

  function edit(id: Service, initial = false) {
    previous = initial ? undefined : id;
    first = initial;
    error = "";
    editing = id;
    dialog.setAttribute("aria-labelledby", "key-title");
    dialog.scrollTop = 0;
    tick().then(() => input?.focus());
  }

  export function ready() {
    return keys?.openrouter !== "missing" && keys?.exa !== "missing";
  }

  export function setup() {
    if (keys?.openrouter === "missing")
      flushSync(() => edit("openrouter", true));
    else if (keys?.exa === "missing") flushSync(() => edit("exa", true));
    dialog.showModal();
  }

  function overview() {
    pending?.abort();
    pending = undefined;
    first = false;
    editing = undefined;
    error = "";
    dialog.setAttribute("aria-labelledby", "settings-title");
    if (dialog.open)
      tick().then(() => {
        const target =
          previous &&
          dialog.querySelector<HTMLButtonElement>(
            "#connect-" + previous + ",#replace-" + previous,
          );
        if (target) target.focus();
        else
          dialog.querySelector<HTMLButtonElement>("#close-settings")?.focus();
      });
  }

  onMount(() => {
    dialog.addEventListener("close", overview);
    return () => dialog.removeEventListener("close", overview);
  });

  async function change(id: Service, key: string | null) {
    if (pending || !keys) return;
    const controller = new AbortController();
    pending = controller;
    error = "";
    try {
      await api("/api/keys", { provider: id, key }, "POST", controller.signal);
      if (!controller.signal.aborted) {
        keys[id] = key === null ? "missing" : "saved";
        changed();
        if (key && first && id === "openrouter" && keys?.exa === "missing") {
          edit("exa", true);
          return;
        }
        previous = id;
        overview();
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        error = cause instanceof Error ? cause.message : String(cause);
        input?.focus();
      }
    } finally {
      if (pending === controller) pending = undefined;
    }
  }
</script>

{#if editing && service}
  <form
    id="key-editor"
    onsubmit={(event) => {
      event.preventDefault();
      if (!input || !editing) return;
      void change(editing, input.value);
      input.value = "";
    }}
  >
    {#if first}
      <div class="step">
        {t(editing === "openrouter" ? "Step 1 of 2" : "Step 2 of 2")}
      </div>
      {#if editing === "exa" && keys?.openrouter === "saved"}
        <div class="connected" role="status">
          {@html icon("checked")}{t("OpenRouter verified and connected")}
        </div>
      {/if}
    {/if}
    <h3 id="key-title">
      {t(
        editing && keys?.[editing] === "saved" ? "Replace key" : service.title,
      )}
    </h3>
    <p id={editing + "-hint"}>{t(service.description)}</p>
    <div class="key-label">
      <label for={"local-" + editing + "-key"}>
        {t(service.name + " API key")}
      </label>
      <a href={service.url} target="_blank" rel="noreferrer">
        {t("Get a key")}{@html icon("external")}
      </a>
    </div>
    <input
      bind:this={input}
      id={"local-" + editing + "-key"}
      class="control"
      type="password"
      required
      autocomplete="off"
      spellcheck="false"
      aria-describedby={editing + "-hint local-notice key-error"}
      readonly={!!pending}
    />
    <p id="key-error" role="alert">{error}</p>
    <button
      class="control primary"
      id={"verify-" + editing}
      type="submit"
      disabled={!!pending}
      aria-busy={!!pending}
    >
      {pending ? t("Verifying…") : t("Verify and connect")}
    </button>
    {#if first}
      <button
        type="button"
        class="quiet-action"
        id="skip-key"
        onclick={() => dialog.close()}
      >
        {t("Skip for now")}
      </button>
    {:else}
      <button
        type="button"
        class="quiet-action"
        id="key-back"
        onclick={overview}
      >
        {t("Back to settings")}
      </button>
    {/if}
    <p id="local-notice">
      {@html icon("info")}<span>
        {t(
          "Enter your key here, never in a chat. Saved unencrypted on this computer.",
        )}
      </span>
    </p>
  </form>
{:else if keys}
  <section id="services">
    <h4>{t("Connections")}</h4>
    {#each rows as { id, icon: glyph, name, purpose } (id)}
      <div class="service" role="group" aria-label={name}>
        {@html icon(glyph)}
        <div class="identity">
          <strong>{name}</strong>
          <span>{t(purpose)}</span>
          {#if keys[id] === "saved"}
            <div class="connected" role="status">
              {@html icon("checked")}{t("Verified and connected")}
            </div>
          {/if}
        </div>
        {#if keys[id] === "external"}
          <span class="external">{t("Set outside Armillary")}</span>
        {:else if keys[id] === "saved"}
          <div class="key-actions">
            <button
              type="button"
              class="quiet-action"
              id={"replace-" + id}
              disabled={!!pending}
              onclick={() => edit(id)}
            >
              {t("Replace key")}
            </button>
            <button
              type="button"
              class="quiet-action"
              id={"remove-" + id}
              disabled={!!pending}
              onclick={() => {
                void change(id, null);
              }}
            >
              {t("Remove key")}
            </button>
          </div>
        {:else}
          <button
            type="button"
            class="control compact primary"
            id={"connect-" + id}
            disabled={!!pending}
            onclick={() => edit(id)}
          >
            {t("Connect")}
          </button>
        {/if}
      </div>
    {/each}
    <p role="alert">{error}</p>
  </section>
{/if}

<style>
  #key-editor > p:first-of-type {
    margin: var(--space-3) 0 var(--space-6);
    color: var(--muted);
  }
  .key-label,
  .key-label a,
  #local-notice,
  .connected,
  .key-actions {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }
  .key-label {
    flex-wrap: wrap;
    justify-content: space-between;
    font-size: 14px;
    margin-bottom: var(--space-2);
  }
  .key-label label {
    font-weight: 600;
  }
  .key-label a {
    text-decoration: none;
  }
  .key-label a:hover {
    text-decoration: underline;
  }
  #key-editor .control {
    width: 100%;
  }
  #key-editor input.control {
    letter-spacing: 0.14em;
  }
  #key-editor .primary {
    margin-top: var(--space-4);
  }
  .quiet-action {
    background: transparent;
    color: var(--muted);
    border: 0;
    padding: 0.5em calc(0.5em + (1lh - 1cap) / 2);
    font: inherit;
    border-radius: var(--radius-control);
  }
  .quiet-action:hover {
    color: var(--ink);
    background: var(--hover);
  }
  #key-editor .quiet-action {
    display: block;
    margin: var(--space-2) auto 0;
    color: var(--ink);
    font-size: 14px;
  }
  #local-notice {
    align-items: flex-start;
    border-top: 1px solid var(--line);
    margin-top: var(--space-5);
    padding-top: var(--space-4);
    gap: var(--space-2);
    color: var(--muted);
    font-size: 14px;
  }
  #local-notice :global(svg) {
    flex: none;
    margin-top: 0.16em;
  }
  [role="alert"]:not(:empty) {
    color: var(--a);
    font-size: 14px;
    margin-top: var(--space-2);
    overflow-wrap: anywhere;
  }
  #services {
    margin-top: var(--space-6);
  }
  .service {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--space-3);
    margin-top: var(--space-4);
    font-size: 14px;
  }
  .service > :global(svg) {
    width: 20px;
    height: 20px;
    color: var(--muted);
  }
  .identity strong {
    display: block;
    font-weight: 600;
    font-size: 16px;
  }
  .identity span,
  .external {
    color: var(--muted);
  }
  .external {
    max-width: 12ch;
    text-align: right;
  }
  .connected {
    color: var(--a);
  }
  .key-actions {
    grid-column: 2/-1;
    margin-left: calc(-0.5em - (1lh - 1cap) / 2);
    flex-wrap: wrap;
  }
  .step,
  #key-editor > .connected {
    margin-bottom: var(--space-2);
    font-size: 14px;
  }
  .step {
    color: var(--muted);
  }
  .connected :global(svg) {
    flex: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    #key-editor,
    #services,
    [role="alert"]:not(:empty) {
      animation: reveal 0.16s ease-out;
    }
    button {
      transition: opacity 0.16s ease-out;
    }
    button:active {
      opacity: 0.75;
    }
  }
  @keyframes reveal {
    from {
      opacity: 0;
      transform: translateY(3px);
    }
  }
</style>
