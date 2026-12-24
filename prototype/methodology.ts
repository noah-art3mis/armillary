import { flushSync, mount, unmount } from "svelte";
import { methodState as method } from "../ui/method-state.svelte.ts";
import MethodOutline from "./MethodOutline.svelte";
import { element as $ } from "../web/elements.ts";
import { graph, type Card } from "./graph.ts";
import { bindPopover, hidePreview } from "./preview.ts";
import { icon } from "../web/icons.ts";
import horizon from "./assets/horizon.svg?raw";

export type Topic = Card & { href?: string; icon: () => string };

export function mountMethodology() {
  const page = $("methodology");
  const outline = page.querySelector<HTMLElement>("#method-outline")!;

  const dialog = $<HTMLDialogElement>("relations");
  const source = document.importNode(
    $<HTMLTemplateElement>("method-data").content,
    true,
  );
  method.title = source.querySelector("h1")!.textContent;

  // Each section groups ideas. Each list item describes how one reference
  // relates to the idea directly above it in docs/methodology.md.
  const records: Record<string, Topic> = {};
  function add(
    label: string,
    kind: string,
    parent: string | undefined,
    glyph: string,
    detail?: string,
    href?: string,
  ) {
    const id = "method-" + Object.keys(records).length;
    records[id] = {
      label,
      summary: label,
      kind,
      parent,
      detail,
      href,
      code: String(Object.keys(records).length + 1).padStart(2, "0"),
      date: "",
      place: "",
      icon: () => glyph,
    };
    return id;
  }
  const root = add("Armillary", "Methodology", undefined, horizon);
  let section: string | undefined, idea: string | undefined;
  for (const el of source.children) {
    if (el.tagName === "H2") {
      section = add(el.textContent, "Question", root, icon("question"));
    } else if (el.tagName === "H3") {
      idea = add(
        el.textContent,
        "Idea",
        section,
        icon("finding"),
        el.nextElementSibling!.textContent,
      );
    } else if (el.tagName === "UL") {
      for (const entry of el.children) {
        const link = entry.querySelector("a")!;
        link.remove();
        add(
          link.textContent,
          link.title,
          idea,
          icon("source"),
          entry.textContent.trim(),
          link.href,
        );
      }
    }
  }
  const children = (id: string) =>
    Object.keys(records).filter((key) => records[key].parent === id);
  let canvas: ReturnType<typeof graph> | null,
    selected: string | null,
    visible: Record<string, Topic>;

  method.close = close;
  method.showConnections = () => dialog.showModal();

  function related(id: string) {
    return [records[id].parent, ...children(id)].filter(
      (key): key is string => !!key,
    );
  }
  function follow(id: string) {
    dialog.close();
    if (!visible[id]) draw(id);
    inspect(id);
  }
  function inspect(id: string) {
    hidePreview();
    selected = id;
    canvas!.select(id);

    flushSync(() => {
      method.item = records[id];
      method.links = { ids: related(id), records, select: follow };
    });
    $("detail").scrollTop = 0;
    $("inspector").focus({ preventScroll: true });
  }
  function close() {
    hidePreview();
    method.item = method.links = undefined;
    const prior = selected;
    selected = null;
    canvas?.select(null);
    if (prior)
      document.getElementById("node-" + prior)?.focus({ preventScroll: true });
  }
  function escape(e: KeyboardEvent) {
    if (
      e.key !== "Escape" ||
      document.querySelector(":modal") ||
      outline.matches(":popover-open")
    )
      return;
    e.stopImmediatePropagation();
    if ($("citation-preview").matches(":popover-open")) hidePreview();
    else close();
  }
  function draw(id = active) {
    active = id;
    navigation.select(active);
    close();
    canvas?.destroy();
    visible = {};
    function visit(id: string, parent?: string, thread?: string) {
      visible[id] = { ...records[id], parent, thread };
      for (const child of children(id)) visit(child, id, thread ?? child);
    }
    visit(active);
    const map = page.querySelector<HTMLElement>(".map")!;
    canvas = graph(map, inspect, close, visible, {
      controls: method.controls,
      redraw: () => {
        const previous = selected;
        draw();
        if (previous) inspect(previous);
      },
    });
    for (const id of Object.keys(visible))
      bindPopover($("node-" + id), () => {
        if (method.item || canvas?.captured) return;
        flushSync(() => (method.preview = visible[id]));
        return page;
      });
  }
  const narrow = matchMedia("(max-width: 850px)");
  const questions = children(root);
  let active = narrow.matches ? children(questions[0])[0] : questions[0];
  const navigation = mount(MethodOutline, {
    target: outline,
    props: {
      root,
      records,
      children,
      choose(id: string) {
        if (outline.matches(":popover-open")) outline.hidePopover();
        draw(id);
      },
    },
  });
  function positionOutline() {
    outline.popover = narrow.matches ? "auto" : null;
  }
  narrow.addEventListener("change", positionOutline);
  positionOutline();
  function showMethodology(show: boolean) {
    if (show === method.visible) return;
    if (show) {
      flushSync(() => (method.visible = true));
      document.addEventListener("keydown", escape, true);
      draw();
    } else {
      if (outline.matches(":popover-open")) outline.hidePopover();
      document.removeEventListener("keydown", escape, true);
      hidePreview();
      dialog.close();
      method.item = method.links = method.preview = undefined;
      selected = null;
      canvas?.destroy();
      canvas = null;
      flushSync(() => (method.visible = false));
    }
  }
  return {
    showMethodology,
    destroy() {
      showMethodology(false);
      narrow.removeEventListener("change", positionOutline);
      void unmount(navigation);
    },
  };
}
