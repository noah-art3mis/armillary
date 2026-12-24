<script module lang="ts">
  const glyphs: Record<string, string> = {
    Action: "↗",
    Finding: "◆",
    Source: "✦",
    "Main claim": "“",
    Subclaim: "”",
    Thread: "⑂",
    Question: "?",
    Search:
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg>',
    Evidence: "≡",
    "Fact-check":
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M13 21H4V3h10l5 5v2M14 3v5h5M8 8h2M8 12h3"/><circle cx="16" cy="16" r="4"/><path d="m19 19 3 3"/></svg>',
  };
</script>

<script lang="ts">
  import type { Card } from "../prototype/graph.ts";
  import { onMount } from "svelte";
  import { graphState, cardAssessment } from "./graph-state.svelte.ts";
  let {
    mounted,
    item,
    id,
    type,
    selected,
    onclick,
    focus,
  }: {
    mounted?: () => void;
    item: Card;
    id?: string;
    type?: string;
    selected?: boolean;
    onclick: (event: MouseEvent) => void;
    focus?: () => void;
  } = $props();
  onMount(() => mounted?.());
  const assessment = $derived(cardAssessment(item));
  const kind = $derived(item.kindName ?? item.kind);
  const heading = $derived(
    kind === item.label ? kind : kind + " · " + item.label,
  );
  const summary = $derived(item.summary ?? item.detail);
  const tag = $derived(
    assessment ? " · " + (item.assessment ?? assessment) : "",
  );
  const caption = $derived(
    (item.code && !/^\d+$/.test(item.code) ? item.code + " · " : "") +
      (["Search", "Source"].includes(item.kind) ? kind : item.label) +
      tag,
  );
  const preview = $derived(!!id && graphState.preview.has(id));
  const summaryStyle = $derived([
    item.kind === "Main claim" || item.kind === "Verdict"
      ? "live:font-display live:text-[16px]/[1.25] live:font-semibold"
      : "live:font-body live:text-[15px]/[1.35] live:font-normal",
    item.kind === "Main claim" &&
      "offline:font-body offline:text-[16px]/[normal] offline:font-semibold",
    item.kind === "Question" &&
      "offline:font-mono offline:text-[13px]/[1.35] offline:font-normal",
    !["Main claim", "Question"].includes(item.kind) &&
      "offline:font-display offline:text-[15px]/[1.25] offline:font-medium offline:max-[1101px]:text-[14px]",
    "offline:max-[641px]:text-[12px]",
  ]);
  const description = $props.id();
  const skills = $derived(item.skills?.join(" · "));
</script>

<button
  class={["point", { preview }]}
  id={id && "node-" + id}
  data-type={type}
  data-kind={item.kind}
  data-inactive={item.inactive ? "" : undefined}
  data-assessment={assessment || undefined}
  data-agent={id && graphState.agent === id ? "" : undefined}
  data-affected={id && graphState.affected.has(id) ? "" : undefined}
  aria-current={id && graphState.step === id ? "step" : undefined}
  aria-busy={id === "claim" ? graphState.busy && !graphState.lost : undefined}
  aria-describedby={item.inactive ? description : undefined}
  aria-label={[item.code, heading + ".", summary, item.date, item.place]
    .filter(Boolean)
    .join(" ") + tag}
  aria-keyshortcuts={focus && "F"}
  aria-pressed={selected}
  title={skills || undefined}
  {onclick}
  ondblclick={focus}
  onkeydown={(event) => {
    if (
      focus &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.toLowerCase() === "f"
    ) {
      event.preventDefault();
      focus();
    }
  }}
>
  <span
    class="glyph font-display text-[25px]/[normal] font-semibold"
    aria-hidden="true"
  >
    {@html item.icon?.() ?? glyphs[item.kind]}
  </span>
  <span
    class={[
      "metadata [.map[data-view=Pyramid]_&]:block font-mono text-[10px] tracking-[0.055em] uppercase max-[1101px]:text-[9px] max-[641px]:wrap-anywhere",
      selected || preview || item.kind === "Idea"
        ? "text-accent"
        : "text-muted",
      (item.kind === "Search" || item.kind === "Fact-check") &&
        "max-[641px]:text-[8px] max-[641px]:tracking-normal",
    ]}
  >
    <b class="text-accent">{item.code}</b>
    {kind}
  </span>
  <span
    class={[
      "summary [.map[data-view=Pyramid]_&]:block my-[5px] mx-0 [.investigation_&]:line-clamp-3 [.investigation_&]:wrap-anywhere max-[641px]:wrap-anywhere",
      summaryStyle,
    ]}
  >
    {summary}
  </span>
  <small
    class={[
      "absolute top-[calc(100%+5px)] bg-paper py-px px-[3px] max-[641px]:text-[9px]",
      assessment ? "text-[var(--assessment)]" : "text-ink",
    ]}
  >
    {caption}
  </small>
  <time class="hidden">
    {[item.date, item.place].filter(Boolean).join(" · ")}
  </time>
  {#if assessment}<span
      class="assessment text-[var(--assessment)] font-mono text-[10px]/[1.4] font-semibold border border-current py-0.5 px-1.5 rounded-sm justify-self-end wrap-anywhere"
    >
      {item.assessment ?? assessment}
    </span>{/if}
  {#if skills}<span
      class="skill-tag block wrap-anywhere text-accent font-mono text-[12px]/[normal] font-normal my-[5px] mx-0"
    >
      {skills}
    </span>{/if}
</button>
{#if item.inactive}<span hidden id={description}>{item.inactive}</span>{/if}
