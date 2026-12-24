<script lang="ts">
  import type { Snippet } from "svelte";
  let { label, editBudget }: { label: Snippet; editBudget: () => void } =
    $props();
  import { workspace } from "./workspace.svelte.ts";
  import { icon } from "./icons.ts";
  const done = $derived(workspace.view?.status === "done");
  const replaying = $derived(!!workspace.playback);
  const playLabel = $derived(workspace.t(workspace.playing ? "Pause" : "Play"));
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
  >
    {#if !done}{@render label()}{/if}
  </div>
  <button
    class="control compact max-[960px]:text-[12px]"
    id="change-budget"
    onclick={editBudget}
    hidden={!workspace.actions?.budget}
  >
    {workspace.t("Budget")}
  </button>
  <button
    class="control compact max-[960px]:text-[12px]"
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
      class="control compact max-[960px]:text-[12px] p-0 w-(--compact-height) flex-none"
      id="play"
      title={playLabel}
      aria-label={playLabel}
      onclick={() => workspace.toggle()}
    >
      {@html icon(workspace.playing ? "pause" : "play")}
    </button>
    <button
      class="control compact max-[960px]:text-[12px] p-0 w-(--compact-height) flex-none"
      id="end"
      title={workspace.t("End replay")}
      aria-label={workspace.t("End replay")}
      onclick={() => workspace.end()}
    >
      {@html icon("end")}
    </button>
  {/if}
</div>
