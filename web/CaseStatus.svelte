<script lang="ts">
  let {
    editBudget,
    summaryHost,
  }: { summaryHost?: HTMLDivElement; editBudget: () => void } = $props();
  import { workspace } from "./workspace.svelte.ts";
  import { icon } from "./icons.ts";
  const done = $derived(workspace.view?.status === "done");
  const replaying = $derived(!!workspace.playback);
  const playLabel = $derived(workspace.t(workspace.playing ? "Pause" : "Play"));
  let status: HTMLDivElement;
  let heading: HTMLDivElement;
  // The same live region announces progress in the toolbar and the final verdict beside the claim.
  $effect(() => {
    const host = done ? summaryHost : heading;
    if (host && status.parentElement !== host) host.prepend(status);
  });
  let run = $state<HTMLButtonElement>();
</script>

<div
  class={[
    "toolbar flex items-center flex-wrap min-w-0 gap-2 max-[960px]:gap-1.5",
    done && !replaying
      ? "me-auto flex-none justify-start"
      : "mx-auto flex-[1_1_0] justify-center px-4 max-[960px]:order-3 max-[960px]:w-full max-[960px]:flex-[1_0_100%] max-[960px]:px-0 max-[960px]:justify-start",
    "max-[960px]:data-replaying:grid max-[960px]:data-replaying:grid-cols-[minmax(0,1fr)_auto_auto_auto] max-[960px]:data-replaying:gap-1",
  ]}
  hidden={!workspace.view}
  id="case-status"
  data-replaying={replaying || undefined}
>
  <div
    class={[
      "case-heading min-w-0 flex-[1_1_0] gap-1 text-center max-[960px]:basis-full",
      done ? "hidden" : "grid",
      replaying &&
        !done &&
        "max-[960px]:col-span-full max-[960px]:flex max-[960px]:justify-center max-[960px]:items-center",
    ]}
    bind:this={heading}
  >
    <div
      bind:this={status}
      id="status"
      role="status"
      class={[
        "case group/status flex flex-wrap items-center border-0 min-w-0 max-w-full wrap-anywhere gap-x-2 gap-y-0.5 font-mono text-[13px]/[normal] font-normal",
        done
          ? "flex-none bg-transparent"
          : "flex-1 justify-center max-[761px]:flex-auto bg-panel [&:is([data-running],[data-paused])]:bg-[color-mix(in_srgb,currentColor_9%,var(--panel))]",
        replaying &&
          !done &&
          "max-[960px]:whitespace-nowrap max-[960px]:flex-none!",
      ]}
      data-verdict={workspace.verdict}
      data-running={(workspace.view?.status === "running" && !workspace.lost) ||
        undefined}
      data-paused={workspace.view?.status === "paused" || undefined}
    >
      {#if done}
        <strong
          class="text-[color:var(--verdict,var(--ink))] font-display text-[clamp(21px,2.5vw,32px)] leading-none font-semibold tracking-[-0.03em] max-[761px]:wrap-anywhere"
        >
          {workspace.label}
        </strong>
      {:else}
        <span
          class="font-body text-[14px]/[1.3] font-medium max-[960px]:text-[12px] group-[:is([data-running],[data-paused])]/status:text-[15px]/[1.5] group-[:is([data-running],[data-paused])]/status:font-semibold group-[:is([data-running],[data-paused])]/status:first-letter:uppercase"
        >
          {workspace.label}
        </span>
      {/if}
      {#if workspace.view?.readOnly && !replaying}
        <small class="font-mono text-[12px]/[1.3] font-normal text-muted">
          {workspace.t("Read-only archive")}
        </small>
      {/if}
    </div>
  </div>
  <div popover="manual" id="cost-details" class="floating-card" role="tooltip">
    {#if workspace.billing}
      {#each [workspace.billing.config, workspace.billing.charges] as rows}
        <dl
          class="grid grid-cols-[auto_minmax(0,1fr)] gap-y-2 gap-x-3 not-first:mt-3 not-first:pt-3 not-first:border-t not-first:border-line"
        >
          {#each rows as [name, value]}<dt
              class="text-muted [dl:last-of-type_&:last-of-type]:text-ink"
            >
              {name}
            </dt>
            <dd class="text-right tabular-nums wrap-anywhere">
              {value}
            </dd>{/each}
        </dl>
      {/each}
      {#each workspace.billing.notes as note}<small>{note}</small>{/each}
    {/if}
  </div>
  <button
    class="control compact"
    id="change-budget"
    onclick={editBudget}
    hidden={!workspace.actions?.budget}
  >
    {workspace.t("Budget")}
  </button>
  <button
    class="control compact"
    id="run"
    disabled={!!run && workspace.pending.has(run)}
    bind:this={run}
    onclick={(event) => workspace.onRun(event.currentTarget)}
    hidden={!workspace.actions?.run}
  >
    {workspace.actions?.run ? workspace.t(workspace.actions.run) : ""}
  </button>
  {#if workspace.playback}
    <input
      id="position"
      class="w-[112px] accent-accent max-[960px]:w-full max-[960px]:min-w-0 max-[960px]:m-0"
      type="range"
      min="0"
      max={workspace.playback.length - 1}
      value={workspace.step}
      aria-label={workspace.t("Replay step")}
      oninput={(event) => workspace.seek(event.currentTarget.valueAsNumber)}
    />
    <label id="speed-field" class="select-field">
      <select
        aria-label={workspace.t("Replay speed")}
        id="speed"
        class="control compact ps-2 pe-(--compact-height)"
        value={workspace.speed}
        onchange={(event) =>
          workspace.setSpeed(Number(event.currentTarget.value))}
      >
        {#each [1, 2, 4, 8, 16] as speed}
          <option value={speed}>{speed}×</option>
        {/each}
      </select>
    </label>
    <button
      class="control compact p-0 w-(--compact-height) flex-none"
      id="play"
      title={playLabel}
      aria-label={playLabel}
      onclick={() => workspace.toggle()}
    >
      {@html icon(workspace.playing ? "pause" : "play")}
    </button>
    <button
      class="control compact p-0 w-(--compact-height) flex-none"
      id="end"
      title={workspace.t("End replay")}
      aria-label={workspace.t("End replay")}
      onclick={() => workspace.end()}
    >
      {@html icon("end")}
    </button>
  {/if}
</div>
