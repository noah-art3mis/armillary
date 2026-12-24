<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { onDestroy } from "svelte";
  import { homeState } from "./home-state.svelte.ts";
  import { transfers } from "./transfers.svelte.ts";
  import BenchmarkPicker from "./BenchmarkPicker.svelte";
  import { library, caseHash, type Summary } from "./home.ts";
  import { thumbnail } from "./thumbnail.ts";
  import { icon } from "./icons.ts";
  let saved: HTMLDialogElement;
  let deletion: HTMLDivElement;
  let pending = $state<string>();
  const previews = new WeakMap<Element, Summary["graph"]>();
  let visible: IntersectionObserver | undefined;
  onDestroy(() => visible?.disconnect());
  function drawPreviews(entries: IntersectionObserverEntry[]) {
    for (const { target, isIntersecting } of entries) {
      const graph = previews.get(target);
      if (!isIntersecting || !target.isConnected || !graph) continue;
      visible?.unobserve(target);
      target.replaceChildren(...thumbnail(graph).childNodes);
    }
  }
  function preview(graph: Summary["graph"]) {
    return (slot: SVGSVGElement) => {
      visible ??= new IntersectionObserver(drawPreviews);
      previews.set(slot, graph);
      visible.observe(slot);
      return () => visible?.unobserve(slot);
    };
  }
  function timestamp(date: string) {
    const locale = document.documentElement.lang;
    return new Date(date).toLocaleString(locale === "en" ? "en-GB" : locale, {
      dateStyle: "short",
      timeStyle: "short",
      hourCycle: "h23",
    });
  }
  function confirmDeletion(trigger: HTMLButtonElement, id: string) {
    pending = id;
    deletion.showPopover({ source: trigger });
    const box = trigger.getBoundingClientRect();
    const gap = parseFloat(
      getComputedStyle(deletion).getPropertyValue("--space-2"),
    );
    deletion.style.left =
      Math.max(gap, box.right - deletion.offsetWidth) + "px";
    const above = box.top - gap - deletion.offsetHeight;
    deletion.style.top =
      (box.bottom + gap + deletion.offsetHeight <= innerHeight
        ? box.bottom + gap
        : Math.max(gap, above)) + "px";
  }
  function remove(button: HTMLButtonElement) {
    const id = pending;
    if (!id || button.disabled) return;
    deletion.hidePopover();
    $library?.remove(button, id);
  }
</script>

<svelte:window onresize={() => deletion.hidePopover()} />
<BenchmarkPicker />

<dialog
  id="saved"
  aria-labelledby="saved-title"
  bind:this={saved}
  onclose={() => visible?.disconnect()}
  onscroll={() => deletion.hidePopover()}
  onclick={(event) => {
    if (
      event.target === saved &&
      event.clientX < saved.getBoundingClientRect().left
    )
      saved.close();
  }}
>
  <div>
    <h3 id="saved-title">{labels.t("Saved investigations")}</h3>
    <button
      id="close-saved"
      onclick={() => saved.close()}
      aria-label={labels.t("Close saved investigations")}
      class="close"
    ></button>
  </div>
  <section id="backup" class="grid gap-3 mb-4 text-[14px]/[1.45] text-muted">
    <p id="guest-history" hidden={!$library?.guest}>
      <strong class="block mb-1 text-ink font-semibold">
        {labels.t("Keep a copy")}
      </strong>{labels.t(
        "Guest access is tied to this browser. Clearing cookies or 30 days of inactivity ends access. Export cases you want to keep.",
      )}
    </p>
    <div class="flex flex-wrap gap-2">
      <button
        id="export-all"
        hidden={!$library?.hosted || !$library?.cases?.length}
        onclick={() => transfers.exportAll()}
        disabled={transfers.exporting}
        class="control compact flex-[1_0_auto]"
      >
        {@html icon("download")}
        {labels.t("Export all")}
      </button>
      <button
        id="import-case"
        onclick={() => transfers.choose()}
        class="control compact flex-[1_0_auto]"
        aria-describedby="zip-help"
      >
        {@html icon("open")}
        {labels.t("Import data")}
      </button>
    </div>
    <p id="zip-help" hidden={!$library?.hosted} class="text-[13px]">
      {labels.t(
        "Unzip the download and import a case.json file to reopen a case. Original files are stored separately in the ZIP.",
      )}
    </p>
    <p role="alert" id="backup-error" class="empty:hidden text-accent">
      {transfers.warning}
    </p>
  </section>
  <p
    id="list-loading"
    role="status"
    hidden={!$library || !!$library.cases || $library.error !== undefined}
  >
    {labels.t("Loading…")}
  </p>
  <p role="alert" id="list-error" class="empty:hidden text-accent">
    {$library?.error ?? ""}
  </p>
  <a
    id="new-case"
    href="#start"
    onclick={() => saved.close()}
    hidden={homeState.visible}
  >
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M8.5 12h7M12 8.5v7" />
    </svg>{labels.t("New investigation")}
  </a>
  <div id="cases">
    {#if $library}
      {#each $library.cases ?? [] as item (item.id)}
        <div
          class="grid grid-cols-[72px_minmax(0,1fr)_auto] gap-x-2 gap-y-1 py-2 wrap-anywhere"
        >
          <a
            href={caseHash(item.id)}
            class="grid grid-cols-subgrid grid-rows-subgrid"
            onclick={() => saved.close()}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 100 80"
              class="self-center w-full text-accent"
              {@attach preview(item.graph)}
            ></svg>
            <span class="pt-2 self-end">{item.title}</span>
          </a>
          <small class="pb-2 text-muted text-balance pointer-events-none">
            {$library.t(item.status)} · {timestamp(item.updatedAt)}
          </small>
          <button
            type="button"
            class="control compact delete-case grid place-items-center self-center"
            aria-label={$library.t("Delete investigation")}
            aria-expanded={pending === item.id}
            aria-controls="delete-case"
            onclick={(event) => confirmDeletion(event.currentTarget, item.id)}
          >
            {@html icon("delete")}
          </button>
        </div>
      {/each}
    {/if}
  </div>
  <p id="empty" hidden={$library?.cases?.length !== 0}>
    {labels.t("No saved investigations")}
  </p>
  <div
    id="delete-case"
    bind:this={deletion}
    onbeforetoggle={(event) => {
      if (event.newState === "closed") pending = undefined;
    }}
    popover
    role="dialog"
    aria-labelledby="delete-title"
    aria-describedby="delete-description"
  >
    <h4 id="delete-title">{labels.t("Delete investigation")}</h4>
    <p id="delete-description">
      {labels.t(
        "Permanently deletes this investigation and its stored files. External copies are not affected.",
      )}
    </p>
    <div>
      <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
      <button
        class="control"
        popovertarget="delete-case"
        popovertargetaction="hide"
        autofocus
      >
        {labels.t("Cancel")}
      </button>
      <button
        class="control danger"
        id="confirm-delete"
        onclick={(event) => remove(event.currentTarget)}
      >
        {labels.t("Delete")}
      </button>
    </div>
  </div>
</dialog>
