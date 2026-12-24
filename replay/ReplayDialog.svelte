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
