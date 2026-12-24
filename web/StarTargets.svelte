<script lang="ts">
  import { flushSync, onDestroy, onMount } from "svelte";
  import { figures, chart, type Point } from "./constellations.ts";
  import { sources, starDetails } from "./star-cards.ts";
  import { showTooltip } from "./costs.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { homeSky } from "./sky.ts";
  import { homeState } from "./home-state.svelte.ts";
  onMount(() => {
    const sky = homeSky(
      document.querySelector<HTMLCanvasElement>("canvas.sky")!,
      matchMedia("(prefers-reduced-motion: no-preference)"),
    );
    homeState.navigateSky = sky?.navigateSky;
    return () => {
      homeState.navigateSky = undefined;
      sky?.destroy();
    };
  });
  type Target = Point & { figure: string };
  const groups = figures.map((figure) =>
    chart(figure).map((point) => ({ ...point, figure: figure.name })),
  );
  const buttons = $state<Record<number, HTMLButtonElement>>({});
  let active = $state.raw<Target>();
  let tip: HTMLDivElement;
  let dismissal: ReturnType<typeof setTimeout> | undefined;
  const t = $derived(workspace.t);
  const star = $derived(active && starDetails(active.hip));
  type Source = keyof typeof sources;
  function number(n: number) {
    return n.toLocaleString(workspace.locale);
  }
  function leave() {
    clearTimeout(dismissal);
    dismissal = setTimeout(() => {
      if (!tip.matches(":hover, :focus-within")) hide();
    }, 200);
  }
  onDestroy(() => clearTimeout(dismissal));
  function hide() {
    clearTimeout(dismissal);
    active = undefined;
    tip.hidePopover();
  }
  function show(point: Target) {
    clearTimeout(dismissal);
    if (active === point) return;
    flushSync(() => (active = point));
    tip.scrollTop = 0;
    showTooltip(buttons[point.hip], tip);
  }
  // Belt stars can share part of a touch target on narrow screens.
  function nearest(e: MouseEvent, group: Target[]) {
    let best = Infinity,
      selected = group[0];
    for (const point of group) {
      const r = buttons[point.hip].getBoundingClientRect();
      const distance = Math.hypot(
        e.clientX - r.left - r.width / 2,
        e.clientY - r.top - r.height / 2,
      );
      if (distance < best) {
        best = distance;
        selected = point;
      }
    }
    show(selected);
  }
  function inside(node: EventTarget | null) {
    return node instanceof Node && tip.contains(node);
  }
</script>

<svelte:document
  onkeydown={(e) => {
    if (e.key === "Escape" && active) {
      if (inside(document.activeElement))
        buttons[active.hip].focus({ preventScroll: true });
      hide();
    }
  }}
  onpointerdown={(e) => {
    if (active && e.target !== buttons[active.hip] && !inside(e.target)) hide();
  }}
/>
<svelte:window onscroll={hide} />
<div id="star-targets" class="absolute inset-0 pointer-events-none">
  {#each groups as group}
    {#each group as point (point.hip)}
      <button
        bind:this={buttons[point.hip]}
        id={"star-" + point.hip}
        type="button"
        class="absolute -top-[9px] -left-[9px] size-[18px] bg-transparent border-0 p-0 pointer-events-auto cursor-pointer rounded-full"
        aria-label={point.name}
        aria-controls="star-tip"
        aria-haspopup="dialog"
        aria-expanded={active === point}
        onpointerenter={(e) => {
          if (e.pointerType !== "touch") nearest(e, group);
        }}
        onpointermove={(e) => {
          if (e.pointerType !== "touch") nearest(e, group);
        }}
        onpointerleave={(e) => {
          if (e.pointerType !== "touch") leave();
        }}
        onfocus={() => show(point)}
        onclick={(e) => (e.detail ? nearest(e, group) : show(point))}
        onblur={(e) => {
          if (!inside(e.relatedTarget)) leave();
        }}
        onkeydown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && active === point) {
            e.preventDefault();
            tip.querySelector("a")?.focus();
          }
        }}
      ></button>
    {/each}
  {/each}
</div>
<div
  bind:this={tip}
  id="star-tip"
  popover="manual"
  role="dialog"
  aria-labelledby="star-name"
  tabindex="-1"
  class="floating-card text-[13px] w-[min(316px,calc(100vw_-_2_*_var(--space-2)))] overflow-auto overscroll-contain"
  ontoggle={(e) => {
    if (e.newState === "closed") active = undefined;
  }}
  onpointerenter={() => clearTimeout(dismissal)}
  onpointerleave={leave}
  onfocusout={(e) => {
    if (!inside(e.relatedTarget)) hide();
  }}
  style:--starlight={star?.color}
  style:--location={star ? ((star.bv + 0.3) / 2) * 100 + "%" : undefined}
>
  {#if active && star}
    {const keys = $derived([
      ...new Set<Source>([
        star.factSource,
        star.distanceSource,
        star.typeSource,
        "d3",
      ]),
    ])}
    {#snippet cite(key: Source)}<sup
        class="font-mono text-[10px] leading-none align-baseline -top-[0.3em] ml-[3px] text-accent"
      >
        {keys.indexOf(key) + 1}
      </sup>{/snippet}
    {#snippet row(label: string, value: string, key: Source)}
      <dt class="text-muted">{t(label)}</dt>
      <dd class="text-right font-mono text-xs leading-[1.4]">
        {value}{@render cite(key)}
      </dd>
    {/snippet}
    <div
      class="star-heading grid grid-cols-[1fr_auto] items-center gap-x-2 text-muted"
    >
      <strong
        class="flex items-center gap-2 text-ink font-display font-semibold text-xl leading-[1.2] before:flex-none before:size-[9px] before:rounded-full before:bg-(--starlight) before:shadow-[0_0_9px_var(--starlight)]"
        id="star-name"
      >
        {active.name}
      </strong><small class="text-right font-mono text-xs leading-[1.4]">
        HIP {active.hip}
      </small>
      <span>{active.figure}</span><span
        class="text-right font-mono text-xs leading-[1.4]"
      >
        {star.bayer}
      </span>
    </div>
    <p class="my-(--space-3)">
      {t(star.observation)}{@render cite(star.factSource)}
    </p>
    <dl
      class="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 border-t border-line pt-2"
    >
      {@render row(
        "Distance",
        "≈ " + number(star.lightYears) + " " + t("light-years"),
        star.distanceSource,
      )}
      {@render row(star.kind, star.spectrum, star.typeSource)}
      {@render row("Catalog magnitude", number(active.mag), "d3")}
      {@render row(
        "Color index (B−V)",
        (star.bv > 0 ? "+" : "") + number(star.bv),
        "d3",
      )}
    </dl>
    <div
      class="spectrum relative h-[5px] my-(--space-3) rounded-(--radius-control) after:absolute after:left-(--location) after:top-1/2 after:-translate-1/2 after:size-[11px] after:bg-(--starlight) after:border-2 after:border-paper after:rounded-full after:shadow-[0_0_0_1px_var(--starlight)]"
      aria-hidden="true"
    ></div>
    <nav
      class="-my-(--space-1) flex flex-wrap gap-x-3 text-xs"
      aria-label={t("Sources")}
    >
      {#each keys as key, i}
        <a
          class="underline underline-offset-[3px] py-1"
          target="_blank"
          rel="noreferrer"
          href={sources[key][1]}
        >
          {i + 1}
          {sources[key][0]}
        </a>
      {/each}
    </nav>
  {/if}
</div>

<style>
  .spectrum {
    background: linear-gradient(
      to right,
      #9bbcff,
      #bfd3ff,
      #dce5ff,
      #ebeeff,
      #fef9ff,
      #fff0e9,
      #ffe8d5,
      #ffdbba,
      #ffd1a3,
      #ffc489,
      #ffb872
    );
  }
</style>
