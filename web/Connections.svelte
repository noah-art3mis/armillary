<script lang="ts">
  import { flushSync, onMount, tick } from "svelte";
  import { icon } from "./icons.ts";
  import type { Configuration, HomeSession } from "./home.ts";

  const quiet =
    "bg-transparent border-0 py-[0.5em] px-[calc(0.5em_+_(1lh_-_1cap)/2)] [font:inherit] rounded-(--radius-control) hover:text-ink hover:bg-(--hover)";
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
      <div class="mb-2 text-[14px] text-muted">
        {t(editing === "openrouter" ? "Step 1 of 2" : "Step 2 of 2")}
      </div>
      {#if editing === "exa" && keys?.openrouter === "saved"}
        <div
          class="mb-2 text-[14px] flex items-center gap-1 text-accent [&_svg]:flex-none"
          role="status"
        >
          {@html icon("checked")}{t("OpenRouter verified and connected")}
        </div>
      {/if}
    {/if}
    <h3 id="key-title">
      {t(
        editing && keys?.[editing] === "saved" ? "Replace key" : service.title,
      )}
    </h3>
    <p class="mt-3 mb-6 text-muted" id={editing + "-hint"}>
      {t(service.description)}
    </p>
    <div
      class="flex items-center gap-1 flex-wrap justify-between text-[14px] mb-2"
    >
      <label class="font-semibold" for={"local-" + editing + "-key"}>
        {t(service.name + " API key")}
      </label>
      <a
        class="flex items-center gap-1 no-underline hover:underline"
        href={service.url}
        target="_blank"
        rel="noreferrer"
      >
        {t("Get a key")}{@html icon("external")}
      </a>
    </div>
    <input
      bind:this={input}
      id={"local-" + editing + "-key"}
      class="control w-full tracking-[0.14em]"
      type="password"
      required
      autocomplete="off"
      spellcheck="false"
      aria-describedby={editing + "-hint local-notice key-error"}
      readonly={!!pending}
    />
    <p
      id="key-error"
      role="alert"
      class="not-empty:mt-2 text-accent text-[14px] wrap-anywhere"
    >
      {error}
    </p>
    <button
      class="control primary w-full mt-4"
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
        class={[quiet, "block mt-2 mx-auto text-ink text-[14px]"]}
        id="skip-key"
        onclick={() => dialog.close()}
      >
        {t("Skip for now")}
      </button>
    {:else}
      <button
        type="button"
        class={[quiet, "block mt-2 mx-auto text-ink text-[14px]"]}
        id="key-back"
        onclick={overview}
      >
        {t("Back to settings")}
      </button>
    {/if}
    <p
      id="local-notice"
      class="flex items-start gap-2 border-t border-line mt-5 pt-4 text-muted text-[14px] [&_svg]:flex-none [&_svg]:mt-[0.16em]"
    >
      {@html icon("info")}<span>
        {t(
          "Enter your key here, never in a chat. Saved unencrypted on this computer.",
        )}
      </span>
    </p>
  </form>
{:else if keys}
  <section id="services" class="mt-6">
    <h4>{t("Connections")}</h4>
    {#each rows as { id, icon: glyph, name, purpose } (id)}
      <div
        class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 mt-4 text-[14px] [&>svg]:size-5 [&>svg]:text-muted"
        role="group"
        aria-label={name}
      >
        {@html icon(glyph)}
        <div>
          <strong class="block font-semibold text-[16px]">{name}</strong>
          <span class="text-muted">{t(purpose)}</span>
          {#if keys[id] === "saved"}
            <div
              class="flex items-center gap-1 text-accent [&_svg]:flex-none"
              role="status"
            >
              {@html icon("checked")}{t("Verified and connected")}
            </div>
          {/if}
        </div>
        {#if keys[id] === "external"}
          <span class="max-w-[12ch] text-right text-muted">
            {t("Set outside Armillary")}
          </span>
        {:else if keys[id] === "saved"}
          <div
            class="col-start-2 -col-end-1 flex items-center gap-1 flex-wrap ml-[calc(-0.5em_-_(1lh_-_1cap)/2)]"
          >
            <button
              type="button"
              class={[quiet, "text-muted"]}
              id={"replace-" + id}
              disabled={!!pending}
              onclick={() => edit(id)}
            >
              {t("Replace key")}
            </button>
            <button
              type="button"
              class={[quiet, "text-muted"]}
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
    <p
      role="alert"
      class="not-empty:mt-2 text-accent text-[14px] wrap-anywhere"
    >
      {error}
    </p>
  </section>
{/if}

<style>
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
