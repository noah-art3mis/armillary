<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import LibraryIcon from "../web/LibraryIcon.svelte";
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  import Byline from "./Byline.svelte";
  import Brand from "./Brand.svelte";
  import { observeChrome, type Logo } from "../prototype/chrome.ts";
  import { onMount, untrack } from "svelte";
  let {
    initialLogo,
    rememberRoute,
    status,
    transfer,
    t = (key) => key,
    spending,
    onReplay,
    preference,
    onLanguage,
    logStyle,
    onStyle,
    readonly,
    canReplay,
    canExport,
    download,
    replay,
    showLibrary,
    showBenchmarks,
    logo = $bindable<Logo>(),
    showSettings,
    home = false,
    configured = false,
    hosted = false,
  }: {
    initialLogo?: Logo;
    rememberRoute?: () => void;
    status?: Snippet;
    transfer?: typeof import("../web/transfers.svelte.ts").transfers;
    t?: (key: string) => string;
    spending?: string;
    onReplay?: () => void;
    preference?: string;
    onLanguage?: (value: string) => void;
    logStyle?: string;
    onStyle?: (style: string) => void;
    readonly?: boolean;
    canReplay?: boolean;
    canExport?: boolean;
    download?: string;
    showBenchmarks?: () => void;
    logo?: Logo;
    showLibrary?: () => void;
    showSettings?: () => void;
    home?: boolean;
    configured?: boolean;
    hosted?: boolean;
    replay?: {
      menu: Snippet;
      share: () => void;
      shareLabel: string;
      visible: boolean;
    };
  } = $props();
  let advanced = $state<HTMLDetailsElement>();
  const live = $derived(!!status && !replay);
  let menu: HTMLElement;
  logo ??= untrack(() => initialLogo ?? "Original");
  let dark = $state(
    typeof document !== "undefined" &&
      document.body.classList.contains("antares"),
  );
  export function changeTheme(value: boolean) {
    dark = value;
    document.body.classList.toggle("antares", value);
  }
  export function toggleTheme() {
    changeTheme(!dark);
  }
  onMount(observeChrome);
</script>

<header
  class={[
    "flex flex-wrap items-center gap-2 py-3",
    live
      ? "relative z-20 has-[:popover-open]:z-auto justify-start pl-4 pr-(--header-end) md:pl-6"
      : "sticky top-0 z-15 justify-between px-4 md:px-6",
    replay &&
      "grid grid-cols-[1fr_minmax(0,1fr)_1fr] max-[959px]:grid-cols-[1fr_3fr_1fr]",
  ]}
>
  {#if !home || !live}<Brand {logo} replay={!!replay} />{/if}
  {@render status?.()}
  <nav
    class={[
      "ml-auto flex flex-wrap items-center justify-end gap-3 sm:gap-5",
      replay && "col-start-3",
    ]}
  >
    {#if !live}<Byline compact={!!replay} />{/if}

    {#if live}
      <!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button
        hidden={!spending}
        id="spent"
        class="control compact cost cursor-help max-[960px]:max-w-[30vw]"
        aria-describedby="cost-details"
      >
        {spending}
      </button>
    {:else}
      <button
        id="share"
        class="[&:not([hidden])]:flex items-center gap-2"
        hidden={!replay?.visible}
        aria-haspopup="dialog"
        onclick={replay?.share}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          stroke="currentColor"
          fill="none"
          stroke-width="1.7"
        >
          <path d="M12 15V3m-5 5 5-5 5 5M4 12v8h16v-8" />
        </svg><span class="max-[761px]:sr-only">
          {replay?.shareLabel ?? "Share"}
        </span>
      </button>
    {/if}
    <button popovertarget="menu" aria-label={labels.t("Menu")} id="more">
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      >
        <path d="M2 4h16M2 10h16M2 16h16" />
      </svg>
    </button>
  </nav>
  <nav
    id="menu"
    class={[
      "fixed top-15 bottom-auto left-auto p-1.5 shadow-[0_10px_30px_#0006] max-h-[calc(100dvh_-_80px)] overflow-auto",
      live
        ? "right-4 min-[960px]:right-(--header-end) w-max max-w-[calc(100vw-2*var(--space-4))]"
        : "right-4 w-[min(244px,_calc(100vw_-_32px))]",
    ]}
    popover
    bind:this={menu}
    ontoggle={(e) => {
      transfer?.toggle();
      if (e.newState === "closed" && advanced) advanced.open = false;
    }}
  >
    {@render replay?.menu()}
    <a
      hidden={!!replay || home}
      id={live ? "menu-new-case" : "new-case"}
      href="#start"
      onclick={() => {
        if (live) menu.hidePopover();
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M8.5 12h7M12 8.5v7" />
      </svg>{labels.t("New investigation")}
    </a>

    {#if live}
      <button
        hidden={!canExport}
        id="save"
        onclick={() => transfer?.save(false)}
      >
        {@html icon("save")}{labels.t("Export data")}
      </button>
      <button
        id="menu-library"
        aria-haspopup="dialog"
        aria-controls="saved"
        onclick={showLibrary}
      >
        <LibraryIcon /><span>{labels.t("Saved investigations")}</span>
      </button>
      <button
        hidden={!canReplay}
        id="replay"
        onclick={(event) => {
          event.currentTarget.closest<HTMLElement>("#menu")?.hidePopover();
          onReplay?.();
        }}
      >
        {@html icon("play")}{labels.t("Replay")}
      </button>
      <!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button
        hidden={!canExport || readonly}
        id="copy-link"
        onclick={() => transfer?.copy()}
      >
        {@html icon("connect")}
        <span>
          {t(
            transfer?.copied
              ? transfer.hosted
                ? "Copied"
                : "Copied · opens on this device"
              : transfer?.hosted
                ? "Copy private case link"
                : "Copy local case link",
          )}
        </span>
      </button>
      <a
        id="show-tokens"
        onclick={rememberRoute}
        href="#tokens"
        hidden={hosted}
      >
        {@html icon("tokens")}{labels.t("Design tokens")}
      </a><button id="settings-toggle" onclick={showSettings}>
        {@html icon("settings")}
        {labels.t("Settings")}
      </button>
      <details
        id="advanced"
        class="not-has-[>button:not([hidden])]:hidden [&>button]:ps-10 [&>button]:wrap-anywhere"
        bind:this={advanced}
      >
        <summary id="advanced-label" class="after:ms-auto">
          {@html icon("advanced")}{labels.t("Advanced")}
        </summary>
        <button
          hidden={!configured}
          id="browse-averitec"
          onclick={() => {
            menu.hidePopover();
            showBenchmarks?.();
          }}
          aria-haspopup="dialog"
        >
          {@html icon("advanced")}
          <span>
            {labels.t("Benchmark cases")}<small
              hidden={!hosted}
              id="benchmark-provider"
              class="block text-muted"
            >
              {labels.t("Downloads from Hugging Face or GitHub")}
            </small>
          </span>
        </button>
        <button
          hidden={!canExport}
          id="download"
          onclick={() => transfer?.save(true)}
        >
          {@html icon("download")}
          {labels.t("Export knowledge graph")}
        </button>
      </details>
    {:else if !replay}
      <a
        href={download}
        id="download"
        hidden={!canExport}
        download="springfield.jsonld"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
        </svg>Download graph
      </a>
    {/if}
    <a class="method-link" onclick={rememberRoute} href="#methodology">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path
          d="M12 6Q8 3 2.5 4.5v14Q8 17 12 20q4-3 9.5-1.5v-14Q16 3 12 6v14"
        />
      </svg>{labels.t("Methodology")}
    </a>
    {#if live}<label
        id="language-field"
        class="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-y-1 gap-x-[11px] py-2.5 px-3 font-body text-[14px]/[1.4] font-normal"
      >
        {@html icon("language")}
        <span>{labels.t("Language")}</span><span class="select-field min-w-0">
          <select
            id="language"
            value={preference}
            onchange={(event) => onLanguage?.(event.currentTarget.value)}
            class="control compact pe-9 w-full"
          >
            <option value="auto">{labels.t("Automatic")}</option>
            <option value="en">English</option>
            <option value="pt-BR">Português (Brasil)</option>
            <option value="es">Español</option>
          </select>
        </span>
      </label>
    {/if}
    <details id="appearance">
      <summary>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v18M15 6v12M18 8v8"
          />
        </svg>{labels.t("Appearance")}
      </summary>
      <label
        class="flex justify-between items-center gap-5 py-1 pr-3 pl-10 text-[14px] text-muted mt-0"
      >
        {labels.t("Theme")}
        <select
          aria-label={labels.t("Theme")}
          id="theme"
          value={dark ? "Antares" : "Polaris"}
          onchange={(e) => changeTheme(e.currentTarget.value === "Antares")}
        >
          <option>Polaris</option>
          <option>Antares</option>
        </select>
      </label><label
        class="flex justify-between items-center gap-5 py-1 pr-3 pl-10 text-[14px] text-muted mt-0"
      >
        {labels.t("Logo")}
        <select aria-label={labels.t("Logo")} id="logo" bind:value={logo}>
          <option>Original</option>
          <option>Horizon</option>
        </select>
      </label>
      {#if live}
        <label
          class="flex justify-between items-center gap-5 py-1 pr-3 pl-10 text-[14px] text-muted mt-0"
        >
          {labels.t("Log view")}<select
            id="log-style"
            value={logStyle}
            onchange={(event) => onStyle?.(event.currentTarget.value)}
          >
            <option value="list">{labels.t("List")}</option>
            <option value="timeline">{labels.t("Timeline")}</option>
          </select>
        </label>
        <label
          class="flex justify-between items-center gap-5 py-1 pr-3 pl-10 text-[14px] text-muted mt-0"
        >
          {labels.t("Animate connections")}<input
            type="checkbox"
            id="animate-connections"
            class="font-body text-[14px]/[1.4] accent-accent"
            checked
          />
        </label>{/if}
    </details>
  </nav>
</header>
