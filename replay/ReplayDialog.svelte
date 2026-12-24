<script lang="ts">
  import type { Snippet, ComponentProps } from "svelte";
  import type { ReplayView } from "./view.ts";
  import Report from "../ui/Report.svelte";
  import ReplayReport from "./ReplayReport.svelte";
  let {
    reference,
    reportContent,
    inspect,
    locale,
    dismiss,
    onunmount,
  }: {
    reference?: Snippet;
    reportContent: ComponentProps<typeof ReplayReport>["content"];
    inspect: ComponentProps<typeof ReplayReport>["inspect"];
    locale: ReplayView["locale"];
    dismiss: () => void;
    onunmount: () => void;
  } = $props();
  const t = $derived(locale.t);
  let report = $state<HTMLDialogElement>();
  let copyStatus = $state("");
  const query = (selector: string) =>
    report!.querySelector<HTMLElement>(selector)!;
  export function isOpen() {
    return !!report?.open;
  }
  export function close() {
    if (reference) dismiss();
    report?.close();
  }
  export function open() {
    if (!reportContent) return;
    copyStatus = "";
    report?.showModal();
    query(".report-sheet").scrollTop = 0;
  }
  async function copyReport() {
    const activeReport = reportContent;
    const summary = query("#report-summary");
    const text = [
      query("#report-title").textContent,
      ...Array.from(
        summary.querySelectorAll<HTMLElement>(":scope > *"),
        (node) =>
          node.id === "report-source"
            ? [
                node.innerText,
                ...Array.from(node.querySelectorAll("a"), (link) => link.href),
              ].join("\n")
            : node.innerText,
      ),
      ...Array.from(
        report!.querySelectorAll<HTMLElement>("#verification p"),
        (p) => p.innerText,
      ),
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      if (report?.open && activeReport === reportContent)
        copyStatus = t("Copied");
    } catch {
      if (report?.open && activeReport === reportContent)
        copyStatus = t("Couldn’t copy. Select and copy the report text.");
    }
  }
</script>

{#snippet reportBody()}
  <ReplayReport content={reportContent} {inspect} />
  <div id="trail"></div>
{/snippet}

{#snippet reportView()}
  <Report
    live={false}
    replay={{
      content: reportBody,
      close: closeReport,
      copy: copyReport,
      copyStatus,
      language: locale.language,
      dismissLabel: t("Dismiss"),
      copyLabel: t("Copy report"),
    }}
  />
{/snippet}

{#snippet inspector()}
  {#if inspected && inspection?.records[inspected]}
    <ReplayInspector
      view={inspection}
      id={inspected}
      {expanded}
      inspect={(id) => inspect(id)}
    />
  {/if}
{/snippet}

{#snippet log()}
  <ReplayLog
    entries={view?.entries ?? []}
    {selected}
    inspect={(id) => inspect(id)}
  />
{/snippet}

<main id="workbench" hidden={route === "methodology"}>
  <Header
    initialLogo={logo}
    {status}
    replay={{
      menu: actions,
      share: () => {
        void share.open();
      },
      shareLabel: t("Share"),
      visible: !!archive,
    }}
  />
  <ReplayImport visible={!archive} {imports} />
  {#snippet notebook()}<Journal
      state={notes}
      cards={view?.cards ?? {}}
      select={(id) => inspect(id)}
      {selected}
      logLabel={t(
        ["en", "pt"].includes(locale.code) ? "Log" : "Investigation log",
      )}
      nodesLabel={t("Nodes")}
    >
      {@render log()}
    </Journal>{/snippet}
  <GraphWorkspace
    {notes}
    {notebook}
    visible={!!archive}
    replay={{
      inspector,
      report: reportView,
      trigger,
      notesTitle: t("Investigation log"),
      connections: t("Connections"),
      expanded,
      detailHidden: !inspectionVisible,
      detailInert: !!hover && !selected,
      detailAbove: hover?.above,
      dismiss: () => {
        if (route !== "methodology") dismiss();
      },
      toggleConnections: () => {
        if (route !== "methodology") expanded = !expanded;
      },
    }}
  />
</main>
<Methodology back={activeLink ?? "#start"} />
<Overlays live={false} />
<ReplayShare {archive} {t} bind:this={share} />
<Report
  bind:dialog={report}
  {reference}
  {onunmount}
  onclose={() => {
    if (reference) dismiss();
  }}
  oncancel={(e) => {
    if (reference) {
      e.preventDefault();
      dismiss();
    }
  }}
  live={false}
  replay={{
    content: reportBody,
    close,
    copy: copyReport,
    copyStatus,
    language: locale.language,
    dismissLabel: t("Dismiss"),
    copyLabel: t("Copy report"),
  }}
/>
