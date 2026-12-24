<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { categories } from "./projections.ts";
  import { eventTitle } from "./events.ts";
  import { hidePreview } from "../prototype/preview.ts";

  let dialog: HTMLDialogElement,
    search: HTMLInputElement,
    content: HTMLDivElement;
  let open = $state(false),
    query = $state(""),
    category = $state("All");
  const groups = $derived(
    open && workspace.view && workspace.snapshot
      ? categories(workspace.view, workspace.t, workspace.snapshot)
      : [],
  );
  const needle = $derived(query.trim().toLocaleLowerCase());
  const matches = $derived(
    groups.map(([key, rows]) => ({
      key,
      rows: rows.filter(({ text, label, fields = [], ids }) =>
        [text, label, ...fields, ...ids.map(code)]
          .join(" ")
          .toLocaleLowerCase()
          .includes(needle),
      ),
    })),
  );
  const active = $derived(
    groups.some(([key]) => key === category) ? category : "All",
  );
  const tabs = $derived([
    { key: "All", count: matches.reduce((n, g) => n + g.rows.length, 0) },
    ...matches.map(({ key, rows }) => ({ key, count: rows.length })),
  ]);
  const visible = $derived(
    matches.filter(
      ({ key, rows }) => rows.length && (key === active || active === "All"),
    ),
  );
  function code(id: string) {
    return "#" + workspace.numbers.get(id);
  }
  function show() {
    workspace.pause();
    hidePreview();
    category = "All";
    query = "";
    open = true;
    content.scrollTop = 0;
    dialog.showModal();
    search.focus();
  }
  function inspect(id: string) {
    dialog.close();
    workspace.onInspect(id);
  }
  $effect(() => {
    const button = document.getElementById("view-knowledge")!;
    button.addEventListener("click", show);
    return () => button.removeEventListener("click", show);
  });
</script>

<dialog
  id="knowledge-view"
  aria-labelledby="knowledge-title"
  bind:this={dialog}
  onclose={() => (open = false)}
  class="w-[900px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] flex-col open:flex bg-panel text-ink rounded-xl p-0 overflow-auto border border-line font-body text-[15px]/[1.45] max-[601px]:max-w-screen max-[601px]:max-h-dvh max-[601px]:rounded-none"
>
  <div
    class="view-switch flex items-center p-3 gap-2 border-b border-line max-[601px]:p-2 max-[601px]:gap-1"
  >
    <strong>{labels.t("Browse")}</strong><button
      class="close static ms-auto shrink-0 size-(--compact-height)"
      id="close-knowledge"
      aria-label={labels.t("Close")}
      onclick={() => dialog.close()}
    ></button>
  </div>
  <h3
    id="knowledge-title"
    class="font-display font-semibold text-[18px]/[1.3] text-center m-4 text-balance wrap-anywhere"
  >
    {workspace.view?.title}
  </h3>
  <input
    class="control mx-3 w-auto flex-none"
    type="search"
    id="browse-query"
    placeholder={labels.t("Search this case")}
    aria-label={labels.t("Search this case")}
    bind:this={search}
    bind:value={query}
    oninput={() => (content.scrollTop = 0)}
  />
  <div
    id="browse-tabs"
    class="flex flex-wrap gap-1 p-3 flex-none max-[601px]:flex-nowrap max-[601px]:overflow-auto"
    role="group"
    aria-label={labels.t("Browse")}
  >
    {#each tabs as tab}
      <button
        class="control compact flex-none aria-pressed:text-accent aria-pressed:border-accent"
        data-category={tab.key}
        aria-pressed={tab.key === active}
        onclick={() => {
          category = tab.key;
          content.scrollTop = 0;
        }}
      >
        {workspace.t(tab.key)} · {tab.count}
      </button>
    {/each}
  </div>
  <div
    id="projection"
    class="overflow-auto min-h-0 [scrollbar-width:thin] pt-1 px-4 pb-4 wrap-anywhere max-[601px]:px-3"
    bind:this={content}
  >
    <div class="knowledge-index">
      {#each visible as group}
        {#if active === "All"}<h4
            class="text-accent font-display font-semibold text-[16px]/[1.3] mt-3 mb-2"
          >
            {workspace.t(group.key)}
          </h4>{/if}
        {#each group.rows as row}
          <div
            class="py-2 border-t border-line grid items-center grid-cols-[minmax(0,1fr)_minmax(0,3fr)_minmax(0,1fr)] gap-2 max-[601px]:grid-cols-[minmax(0,1fr)_auto]"
          >
            <small
              class="font-mono text-[12px]/[1.4] text-muted max-[601px]:col-span-full"
            >
              {row.label}
            </small>
            <span>{row.text}</span>
            <div
              class="premises justify-self-end flex flex-wrap gap-1 max-[601px]:max-w-32"
            >
              {#each row.ids as id}
                {const title = $derived(
                  eventTitle(workspace.snapshot!.index.get(id)!, workspace.t),
                )}
                <button
                  type="button"
                  class="chip font-mono text-[12px]/[1.4] text-accent rounded-(--radius-control) py-1 px-2 bg-panel"
                  data-premise={id}
                  {title}
                  aria-label={code(id) + " " + title}
                  onclick={() => inspect(id)}
                >
                  {code(id)}
                </button>
              {/each}
            </div>
          </div>
        {/each}
      {:else}
        <p class="text-center text-muted">{workspace.t("No matches")}</p>
      {/each}
    </div>
  </div>
</dialog>
