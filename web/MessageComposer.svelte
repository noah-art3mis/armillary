<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { references, eventTitle } from "./events.ts";
  import { onMount, flushSync } from "svelte";
  let message: HTMLTextAreaElement;
  let send = $state<HTMLButtonElement>();
  const ids = $derived.by(() => {
    try {
      return references(workspace.view?.events ?? [], workspace.message);
    } catch {
      return [];
    }
  });
  const target = $derived(
    ids[0] ??
      (workspace.target === undefined ? workspace.selected : workspace.target),
  );
  const pinned = $derived(
    target ? workspace.snapshot?.index.get(target) : undefined,
  );
  const label = $derived(
    !pinned
      ? ""
      : ids.length > 1
        ? ids.map((id) => "#" + workspace.numbers.get(id)).join(" · ")
        : "#" +
          workspace.numbers.get(pinned.id) +
          " · " +
          eventTitle(pinned, workspace.t),
  );
  function submit(event: SubmitEvent) {
    event.preventDefault();
    const text = workspace.message.trim();
    if (!send || !workspace.view || !text) return;
    try {
      references(workspace.view.events, text);
    } catch (error) {
      workspace.error = error instanceof Error ? error.message : String(error);
      return;
    }
    workspace.send(send, {
      action: "message",
      text,
      target: target ?? undefined,
    });
  }
  function input() {
    flushSync(() => (workspace.message = message.value));
    if (!message.value) workspace.target = undefined;
    else
      workspace.target =
        workspace.target === undefined
          ? (workspace.selected ?? null)
          : workspace.target;
  }
  let messageResize: Animation | undefined;
  function sizeMessage() {
    const start = message.offsetHeight;
    messageResize?.cancel();
    message.style.height = "auto";
    if (message.value && message.clientWidth)
      message.style.height = message.scrollHeight + "px";
    const end = message.offsetHeight;
    if (
      start &&
      end &&
      start !== end &&
      matchMedia("(prefers-reduced-motion: no-preference)").matches
    ) {
      messageResize = message.animate(
        { height: [start + "px", end + "px"] },
        { duration: 160, easing: "ease-out" },
      );
    }
  }
  $effect(() => {
    workspace.message;
    sizeMessage();
  });
  onMount(() => {
    let width: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (width !== entry.contentRect.width) {
        width = entry.contentRect.width;
        sizeMessage();
      }
    });
    observer.observe(message);
    return () => {
      observer.disconnect();
      messageResize?.cancel();
    };
  });
</script>

<form
  id="compose"
  onsubmit={submit}
  hidden={!workspace.actions?.compose}
  class="m-3 shrink-0 rounded-xl border border-line bg-panel overflow-hidden"
>
  <div
    id="target-row"
    class="row flex items-center flex-wrap p-2 gap-2 max-h-[12vh] overflow-auto"
    hidden={!pinned}
  >
    <span
      id="target"
      class="min-w-0 wrap-anywhere flex-1 text-[13px] text-accent"
    >
      {label}
    </span><button
      class="control compact ml-auto"
      id="clear"
      hidden={ids.length > 0}
      onclick={() => {
        workspace.target = workspace.message ? null : undefined;
        workspace.clearSelection();
      }}
      type="button"
      aria-label={labels.t("Remove target")}
    >
      ×
    </button>
  </div>
  <div class="flex items-end p-[5px] gap-1">
    <textarea
      id="message"
      onkeydown={(event) => {
        if (
          event.key !== "Enter" ||
          event.shiftKey ||
          event.isComposing ||
          event.defaultPrevented
        )
          return;
        event.preventDefault();
        if (send && !event.repeat && !workspace.pending.has(send))
          message.form?.requestSubmit(send);
      }}
      bind:this={message}
      value={workspace.message}
      oninput={input}
      class="block w-full resize-none rounded-md flex-1 min-w-0 py-[6px] px-[7px] font-body text-[14px] leading-[20px] bg-transparent max-h-[22vh] overflow-x-hidden placeholder-shown:truncate"
      aria-label={labels.t("Message to the investigator")}
      placeholder={labels.t("Ask about #04 or correct a detail")}
      rows="1"
      required></textarea>
    <button
      id="send"
      disabled={!!send && workspace.pending.has(send)}
      bind:this={send}
      class="control compact ml-auto primary"
    >
      {labels.t("Send")}
    </button>
  </div>
</form>
