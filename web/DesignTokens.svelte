<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { onMount } from "svelte";
  import type { auditControls } from "./tokens.ts";
  import type { RenderInspector } from "./token-examples.ts";
  import TokenControlCopy from "./TokenControlCopy.svelte";
  import TokenExamples from "./TokenExamples.svelte";
  import { caseTab, caseQuery } from "./sheet-controls.ts";
  import { icon, nodeTypes } from "./icons.ts";
  import { label, number } from "./events.ts";

  let {
    container,
    renderInspector,
    auditControls: auditMountedControls,
  }: {
    container: HTMLElement;
    renderInspector: RenderInspector;
    auditControls: typeof auditControls;
  } = $props();

  const colors = [
    ["--paper", "Canvas"],
    ["--panel", "Surface"],
    ["--ink", "Text"],
    ["--muted", "Secondary text"],
    ["--a", "Accent"],
    ["--line", "Border"],
    ["--grid", "Graph grid"],
  ];
  const typography = [
    ["--font-display", "h3", "Where was the video filmed?"],
    ["--font-body", "p", "PolitiFact traced the video to Canton, Ohio."],
    ["--font-mono", "small", "PolitiFact · 12 Sep 2024"],
  ] as const;
  const spacing = [
    "--space-1",
    "--space-2",
    "--space-3",
    "--space-4",
    "--space-5",
    "--space-6",
    "--radius-control",
  ];
  const swatches: HTMLSpanElement[] = [];
  const fonts: HTMLElement[] = [];
  const samples: Record<string, HTMLElement> = {};
  let active = $state(true);
  let audit = $state.raw<ReturnType<typeof auditControls>>();
  let values = $state.raw<Record<string, string>>({});
  let paint = $state.raw<string[]>([]);
  let fontDetails = $state.raw<string[]>([]);

  function token(name: string) {
    return name + " · " + (values[name] ?? "");
  }
  function checkControls() {
    audit = auditMountedControls(container, samples);
  }
  onMount(() => {
    const computed = getComputedStyle(container);
    values = Object.fromEntries(
      [
        ...spacing,
        "--a",
        "--control-height",
        "--compact-height",
        "--chip-height",
      ].map((name) => [name, computed.getPropertyValue(name).trim()]),
    );
    paint = swatches.map((node) => getComputedStyle(node).backgroundColor);
    fontDetails = fonts.map((node) => {
      const style = getComputedStyle(node);
      return style.fontFamily + " · " + style.fontSize;
    });
    checkControls();
  });
</script>

{#snippet action(text: string, kind: string, style: string)}
  <button class={style} type="button">{@html icon(kind)}{text}</button>
{/snippet}

<h2>{labels.t("Design tokens")}</h2>
<section class="token-audit">
  <h3>Style check</h3>
  <button type="button" class="control compact" onclick={checkControls}>
    Check again
  </button>
  <div role="status">
    {#if audit}
      <strong>
        {audit.differences.length} mismatched · {audit.checked}
        {labels.t("checked")}
      </strong>
      <p>
        Compared typography for mounted controls and dimensions for {audit.measured}
        visible, enabled controls. Open a case first to include its controls.
      </p>
      {#if audit.differences.length}
        <ul>
          {#each audit.differences as { name, variant, changes }}
            <li>
              <code>{name} · {variant}</code>
              {#each changes as { property, actual, expected } (property)}
                <p>{property} · {actual} → {expected}</p>
              {/each}
            </li>
          {/each}
        </ul>
      {/if}
      {#if audit.unclassified.length}
        <details>
          <summary>
            Review controls without a shared style ({audit.unclassified.length})
          </summary>
          {#each audit.unclassified as name (name)}<code>{name}</code>{/each}
        </details>
      {/if}
    {/if}
  </div>
</section>

<section class="token-controls">
  <h3>Controls</h3>
  <div>
    <code>{token("--control-height")}</code>
    <button type="button" class="control primary" bind:this={samples.primary}>
      {labels.t("Submit")}
    </button>
    <button type="button" class="control" bind:this={samples.button}>
      {labels.t("Add files")}
    </button>
    <button type="button" class="control danger" bind:this={samples.danger}>
      {labels.t("Delete")}
    </button>
    <button type="button" class="control" disabled>{labels.t("Resume")}</button>
  </div>
  <div>
    <code>{token("--control-height")}</code>
    <input
      class="control"
      placeholder="Budget in USD"
      aria-label="Budget in USD"
      bind:this={samples.input}
    />
    <label class="select-field">
      <select
        class="control"
        aria-label="Example provider"
        bind:this={samples.select}
      >
        <option>OpenRouter</option>
      </select>
    </label>
    <button
      type="button"
      class="control search-picker"
      bind:this={samples.search}
    >
      {@html icon("search")}<span>Exa</span>
    </button>
  </div>
  <div>
    <code>{token("--control-height")}</code>
    <button type="button" class="dataset-tab" bind:this={samples.datasetTab}>
      AVeriTeC
    </button>
  </div>
  <div>
    <code>{token("--a")}</code>
    <button type="button" class={caseTab} bind:this={samples.caseTab}>
      {labels.t("Nodes")}
    </button>
    <input
      class={caseQuery}
      placeholder={labels.t("Search this case")}
      aria-label={labels.t("Search this case")}
      bind:this={samples.caseQuery}
    />
    <button type="button" class="read-more" bind:this={samples.readMore}>
      {labels.t("Read more")}
    </button>
  </div>
  <div>
    <code>{token("--compact-height")}</code>
    <button type="button" class="control compact" bind:this={samples.compact}>
      {labels.t("Replay")}
    </button>
    <button type="button" class="control compact cost" bind:this={samples.cost}>
      $0.00
    </button>

    <button
      type="button"
      class="control compact"
      aria-pressed={active}
      onclick={() => (active = !active)}
    >
      Selected
    </button>
    <button type="button" class="text-action" bind:this={samples.text}>
      {labels.t("Pin")}
    </button>
  </div>
  <div>
    <code>{token("--a")}</code>
    <input
      type="checkbox"
      placeholder={labels.t("Use guest credits")}
      aria-label={labels.t("Use guest credits")}
      checked
      bind:this={samples.checkbox}
    />
    <span>{labels.t("Use guest credits")}</span>
  </div>
  <div>
    <code>{token("--chip-height")}</code>
    <button type="button" class="citation" bind:this={samples.citation}>
      1
    </button>
    <span>Debate transcript</span>
  </div>
  <div>
    <code>Primary</code>
    {@render action("Submit", "instruction", "control primary")}
    <button
      type="button"
      class="control compact primary"
      bind:this={samples.compactPrimary}
    >
      {labels.t("Send")}
    </button>
    <button
      type="button"
      class="control compact primary report-link"
      bind:this={samples.report}
    >
      {labels.t("Open report")}
    </button>
  </div>
  <div>
    <code>With icon</code>
    {@render action("Time and place", "time", "control")}
    {@render action("Add files", "attach", "control")}
    {@render action("Budget", "budget", "control")}
  </div>
  <div>
    <code>Quiet</code>
    <TokenControlCopy id="notes-toggle" expanded={false} />
    <TokenControlCopy id="notes-toggle" expanded={true} />
    <TokenControlCopy id="branches-toggle" />
  </div>
  <div>
    <code>Icon only</code>
    <TokenControlCopy id="more" className="token-more" />
    <button
      type="button"
      aria-label={labels.t("Pin")}
      data-pin=""
      bind:this={samples.pin}
    >
      {@html icon("pin")}
    </button>
    <button type="button" class="close" aria-label={labels.t("Close")}></button>
  </div>
  <div>
    <code>Zoom</code>
    <div class="zoom-tools token-zoom">
      <TokenControlCopy id="zoom-out" />
      <TokenControlCopy id="zoom-in" />
    </div>
  </div>
  <div>
    <code>{labels.t("Menu")}</code>
    <div class="token-menu">
      <TokenControlCopy id="settings-toggle" />
      <TokenControlCopy id="save" />
      <TokenControlCopy id="menu-library" />
    </div>
  </div>
  <div>
    <code>Report</code>
    <TokenControlCopy id="dismiss-report" />
    <TokenControlCopy id="copy-report" />
  </div>
  <div>
    <code>Citation</code>
    {#each ["source", "passage", "finding", "search"] as kind, i (kind)}
      {@render action(number(i + 1), kind, "chip citation")}
    {/each}
  </div>
  <div>
    <code>Disclosure</code>
    <details>
      <summary>{labels.t("View errors")}</summary>{labels.t("Unavailable")}
    </details>
  </div>
</section>

<TokenExamples {renderInspector} />

<section class="token-colors">
  <h3>Palette</h3>
  {#each colors as [name, title], i (name)}
    <div>
      <span style:background-color={"var(" + name + ")"} bind:this={swatches[i]}
      ></span>
      <strong>{title}</strong><code>{name}</code><code>{paint[i]}</code>
    </div>
  {/each}
</section>
<section class="token-type">
  <h3>Typography</h3>
  {#each typography as [name, tag, text], i (name)}
    <div>
      <svelte:element this={tag} bind:this={fonts[i]}>{text}</svelte:element>
      <code>{name} · {fontDetails[i]}</code>
    </div>
  {/each}
</section>
<section class="token-space">
  <h3>Spacing and corners</h3>
  {#each spacing as name (name)}
    <div>
      <code>{name}</code>
      <span
        style:border-radius={name === "--radius-control"
          ? "var(" + name + ")"
          : undefined}
        style:inline-size={name === "--radius-control"
          ? undefined
          : "var(" + name + ")"}
      ></span>
      <code>{values[name]}</code>
    </div>
  {/each}
</section>
<section class="type-icons">
  <h3>Node icons</h3>
  {#each nodeTypes as type (type)}
    <span>{@html icon(type)}{label({ type })}</span>
  {/each}
  {#each ["supports", "contradicts"] as type (type)}
    <span>{@html icon("finding", type)}{"Finding · " + type}</span>
  {/each}
</section>
