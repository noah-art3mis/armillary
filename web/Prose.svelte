<script lang="ts">
  import EventChip from "./EventChip.svelte";
  import type { Citation } from "./journal-view.ts";
  import type { InvestigationEvent } from "../domain/events.ts";
  import { answerLinks } from "./answer-links.ts";
  import { markdownBody, reportBody } from "./report-markdown.ts";
  let {
    text,
    format = "report",
    events,
    citation,
  }: {
    text: string;
    format?: "report" | "markdown" | "plain";
    events?: InvestigationEvent[];
    citation?: Citation;
  } = $props();

  // Only traverse elements from the restricted Markdown renderer. Source HTML remains text.
  const content = $derived.by(() => {
    const body =
      format === "report"
        ? reportBody(text)
        : format === "markdown"
          ? markdownBody(text)
          : document.createElement("div");
    if (format === "plain") body.textContent = text;
    const citations =
      events && citation ? answerLinks(body, events, citation) : undefined;
    return { body, citations };
  });
  function attributes(node: Element) {
    return Object.fromEntries(
      Array.from(node.attributes, ({ name, value }) => [name, value]),
    );
  }
</script>

{#snippet children(parent: Element)}
  {#each Array.from(parent.childNodes) as node}
    {const parts = $derived(content.citations?.get(node))}
    {#if parts}{#each parts as part}{#if typeof part === "string"}{part}{:else}<EventChip
            item={part}
            citation
          />{/if}{/each}
    {:else if node instanceof HTMLBRElement}<br />
    {:else if node instanceof HTMLElement}<svelte:element
        this={node.localName}
        {...attributes(node)}
      >
        {@render children(node)}
      </svelte:element>
    {:else}{node.textContent}{/if}
  {/each}
{/snippet}
{@render children(content.body)}
