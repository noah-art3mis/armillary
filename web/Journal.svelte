<script lang="ts">
  const quoted = /^(?:“[^]*”|"[^]*"|«[^]*»|‘[^]*’)$/;
  import { journal, logText, type LogState, type Entry } from "./journal.ts";
  import type { LogOptions } from "./journal-view.ts";
  import { assessment } from "../projections/assessment.ts";
  import { classification, finalNote } from "./report-content.ts";
  import { isObservation } from "../domain/premises.ts";
  import { investigatorUpdate } from "../domain/conversation.ts";
  import { english } from "./language.ts";
  import { eventTitle } from "./events.ts";
  import { displayTime } from "./time.ts";
  import { failureText } from "./transport.ts";
  import { annotateAnswer } from "./answer-links.ts";
  import { reportBody } from "./report-markdown.ts";
  import { previewText } from "./read-more.ts";

  let {
    state,
    options,
    replaying = false,
    reading,
  }: {
    state: LogState;
    options: LogOptions;
    replaying?: boolean;
    reading?: Set<string>;
  } = $props();
  const { chip, citation, openReport, t = english } = $derived(options);
  const view = $derived(options.view ?? assessment(state.events));
  const { conversation, verdict, investigation } = $derived(view);
  const answer = $derived(finalNote({ ...state, events: investigation }));

  function references({ event: e, sources }: Entry) {
    const ids = new Set([...(e.links ?? []), ...sources.map((s) => s.id)]);
    if (
      e.parent &&
      ["message", "correction", "instruction", "stop", "observation"].includes(
        e.type,
      )
    )
      ids.add(e.parent);
    for (const ref of e.references ?? []) ids.add(ref.id);
    if (e.type === "passage" && e.parent) ids.delete(e.parent);
    return [...ids].filter((id) => !conversation.has(id));
  }
  function excerpt(id: string) {
    return (host: HTMLElement) => {
      if (!reading) return;
      const text = host.firstElementChild;
      if (!(text instanceof HTMLElement)) return;
      text.classList.add("excerpt");
      return previewText(text, t, host, reading, id + "-" + text.tagName);
    };
  }
  function append(button: HTMLButtonElement) {
    return (host: HTMLElement) => {
      host.append(button);
      return () => button.remove();
    };
  }
  function prose(text: string, markdown: boolean) {
    return (host: HTMLElement) => {
      if (markdown) host.replaceChildren(...reportBody(text).childNodes);
      else host.textContent = text;
      annotateAnswer(host, state.events, citation);
    };
  }
  function titleButton(id: string, text: string) {
    const button = chip(id, text);
    button.querySelector("svg")?.remove();
    return button;
  }
  const entries = $derived(journal(state.events, view));
</script>

{#each entries as entry, i (entry.errors ? "errors" : "event:" + entry.event.id)}
  {const { event: e, errors, leads } = $derived(entry)}
  {const { role, text } = $derived(logText(e, t))}
  {const chat = $derived(conversation.has(e.id))}
  {const reply = $derived(
    chat &&
      ((e.type === "note" && conversation.has(e.parent)) ||
        e.type === "report"),
  )}
  {const update = $derived(investigatorUpdate(e) && e.detail)}
  {const title = $derived(titleButton(e.id, update || text))}
  {const status = $derived(
    e.status === "complete"
      ? null
      : e.status === "pending"
        ? "In progress"
        : e.status,
  )}
  {const kind = $derived(
    reply
      ? t("Answer")
      : errors
        ? t("Update")
        : e.type === "report" && e !== verdict
          ? t("Previous verdict")
          : role,
  )}
  {const refs = $derived(references(entry))}
  <article
    class="entry journal-item"
    aria-current={replaying && i === entries.length - 1 ? "step" : undefined}
    data-event={errors ? undefined : e.id}
    data-verdict={e === verdict ? classification(e) : undefined}
  >
    <small>
      {["#" + title.dataset.number, kind, status && t(status)]
        .filter(Boolean)
        .join(" · ")}
    </small>
    {#if errors}
      <div class="excerpt-wrap" {@attach excerpt(e.id)}>
        <p>
          {t(
            "Some actions failed. The investigator kept the evidence collected so far.",
          )}
        </p>
      </div>
      <details data-disclosure="errors">
        <summary>{t("View errors")}</summary>
        {#each errors as error}
          <div data-event={error.id}>
            <small>#{chip(error.id).dataset.number} · {t("Tool error")}</small>
            <p>{eventTitle(error, t)}</p>
            <p>{error.detail}</p>
          </div>
        {/each}
      </details>
    {:else}
      {#snippet citations()}
        {#if refs.length}<span
            {@attach (host) => {
              host.append(...refs.map((id) => citation(id)));
            }}
          ></span>{/if}
      {/snippet}
      {#if !chat && e !== answer}
        {#if update}
          <div class="excerpt-wrap" {@attach excerpt(e.id)}>
            <p>{update}</p>
          </div>
        {:else}
          <div
            class="excerpt-wrap"
            {@attach append(title)}
            {@attach excerpt(e.id)}
          ></div>
          {@render citations()}
        {/if}
      {/if}
      {#if chat && (e.type === "note" || e.type === "report")}
        <div class="excerpt-wrap" {@attach excerpt(e.id)}>
          <div
            class="report-body"
            {@attach prose(e.detail || text, true)}
          ></div>
        </div>
      {:else if chat}
        <div class="excerpt-wrap" {@attach excerpt(e.id)}>
          <p>{update || text}</p>
        </div>
      {:else if e === answer || e === verdict}
        <button
          class="report-link control compact primary"
          type="button"
          onclick={openReport}
        >
          {verdict ? t("Open report") : t("Open provisional report")}
        </button>
      {:else if e.query || e.type === "search"}
        {const excluded = $derived(
          e.excludedByDate && t("Excluded by date") + " · " + e.excludedByDate,
        )}
        {const detail = $derived(
          e.status === "complete" || e.status === "failed" ? e.detail : "",
        )}
        {const description = $derived(
          [e.query, excluded, detail].filter(Boolean).join("\n"),
        )}
        {#if description}<div class="excerpt-wrap" {@attach excerpt(e.id)}>
            <p>{description}</p>
          </div>{/if}
      {:else if isObservation(e)}
        {const quote = $derived(e.quote.trim())}
        <div class="excerpt-wrap" {@attach excerpt(e.id)}>
          <blockquote>
            {quoted.test(quote) ? quote : "“" + quote + "”"}
          </blockquote>
        </div>
      {:else if !update && e.type !== "source" && e.detail && e.detail !== e.title && e.detail !== e.url}
        <div class="excerpt-wrap" {@attach excerpt(e.id)}>
          {#if e.type === "finding"}<p
              {@attach prose(e.detail, false)}
            ></p>{:else}<p>{e.detail}</p>{/if}
        </div>
      {/if}
      {#if e.dateWarning}<small>{t(e.dateWarning)}</small>{/if}
      {#if chat || e === answer || update}{@render citations()}{/if}
      {#if leads.length}
        <details data-disclosure={"leads:" + e.id}>
          <summary>{t("Links from this source")}</summary>
          {#each leads as lead}<div
              {@attach append(chip(lead.id))}
            ></div>{/each}
        </details>
      {/if}
    {/if}
  </article>
{/each}
{#each state.failures ?? [] as failure}
  <article class="journal-item entry" data-event={failure.incidentId}>
    <small>{displayTime(failure.at)}</small>
    <div class="excerpt-wrap" {@attach excerpt(failure.incidentId)}>
      <p>{failureText(failure, t)}</p>
    </div>
    <code>{failure.incidentId}</code>
  </article>
{/each}
