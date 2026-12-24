import { mount, unmount } from "svelte";
import MethodLinks from "./MethodLinks.svelte";
import MethodReader from "./MethodReader.svelte";
import MethodOutline from "./MethodOutline.svelte";
import { element as $ } from "../web/elements.ts";
import { graph, type Card } from "./graph.ts";
import { bindPopover, hidePreview } from "./preview.ts";
import { icon } from "../web/icons.ts";
import horizon from "./assets/horizon.svg?raw";

export type Topic = Card & { href?: string; icon: () => string };
type Renderer = (body: HTMLElement, item: Topic) => HTMLElement;

export function mountMethodology(live = false) {
  const page = $("methodology");
  const outline = page.querySelector<HTMLElement>("#method-outline")!;

  const reader = $("inspector");
  const panel = $("detail");
  const dialog = $<HTMLDialogElement>("relations");
  const dismiss = $("dismiss"),
    connections = $("connections");

  const map = page.querySelector<HTMLElement>(".map")!;
  const source = document.importNode(
    $<HTMLTemplateElement>("method-data").content,
    true,
  );
  page.querySelector("h1")!.textContent =
    source.querySelector("h1")!.textContent;
  const workbench = $("workbench");
  for (const name of ["Pyramid", "Constellation"]) {
    const button = workbench
      .querySelector('[data-layout="' + name + '"]')!
      .cloneNode(true);
    page.querySelector(".method-switch")!.append(button);
  }
  for (const name of [
    "zoom-out",
    "pan-mode",
    "zoom-in",
    "center-map",
    "minimap",
  ]) {
    const control = workbench
      .querySelector('[data-camera="' + name + '"]')!
      .cloneNode(true) as Element;
    control.removeAttribute("id");
    page.querySelector(".method-camera")!.append(control);
  }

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

  let render: Renderer | undefined;
  let detailView: Record<string, unknown> | undefined;
  let previewView: Record<string, unknown> | undefined;
  let linksView: Record<string, unknown> | undefined;

  function clearViews() {
    if (detailView) void unmount(detailView);
    if (previewView) void unmount(previewView);
    if (linksView) void unmount(linksView);
    detailView = previewView = linksView = undefined;
  }
  function useMethodInspector(renderer: Renderer) {
    render = renderer;
  }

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

    clearViews();
    reader.replaceChildren();
    if (render) render(reader, records[id]).id = "detail-title";
    else
      detailView = mount(MethodReader, {
        target: reader,
        props: { item: records[id], preview: false },
      });
    linksView = mount(MethodLinks, {
      target: reader,
      props: { ids: related(id), records, select: follow },
    });
    reader.tabIndex = -1;
    panel.hidden = false;
    panel.scrollTop = 0;
    reader.focus({ preventScroll: true });
  }
  function close() {
    hidePreview();
    panel.hidden = true;
    const prior = selected;
    selected = null;
    canvas?.select(null);
    if (prior)
      document.getElementById("node-" + prior)?.focus({ preventScroll: true });
  }
  function showConnections() {
    $("relations-title").textContent = records[selected!].label;
    const target = $("relationships");
    target.replaceChildren();
    const links = mount(MethodLinks, {
      target,
      props: {
        ids: related(selected!),
        records,
        select: follow,
        withKinds: true,
      },
    });
    dialog.addEventListener("close", () => void unmount(links), { once: true });
    dialog.showModal();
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
    canvas = graph(map, inspect, close, visible);
    for (const [id, item] of Object.entries(visible))
      bindPopover($("node-" + id), (body) => {
        if (canvas?.captured) return;
        if (render) render(body, item);
        else {
          if (previewView) void unmount(previewView);
          previewView = mount(MethodReader, {
            target: body,
            props: { item, preview: true },
          });
        }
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
  const heading = page.querySelector(".method-heading")!;
  const body = page.querySelector(".method-body")!;
  // Borrow the workbench's inspector for this route, preserving a pinned
  // investigation and its event handlers across history navigation.
  function mountPanel() {
    const home = panel.parentNode!;
    const original = [...reader.childNodes];
    const oldClose = dismiss.onclick,
      oldConnections = connections.onclick;
    const hidden = panel.hidden,
      linked = connections.hidden;
    map.parentNode!.append(panel);
    connections.hidden = false;
    connections.onclick = showConnections;
    dismiss.onclick = close;
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("keydown", escape, true);
      hidePreview();
      dialog.close();
      connections.hidden = linked;
      connections.onclick = oldConnections;
      dismiss.onclick = oldClose;
      clearViews();
      reader.replaceChildren(...original);
      home.append(panel);
      panel.hidden = hidden;
    };
  }
  let restorePanel: (() => void) | undefined;
  function showMethodology(show: boolean) {
    page.hidden = !show;
    if (page.hidden) {
      if (outline.matches(":popover-open")) outline.hidePopover();
      restorePanel?.();
      restorePanel = undefined;
      canvas?.destroy();
      canvas = null;
      heading.remove();
      body.remove();
    } else if (!canvas) {
      page.append(heading, body);
      restorePanel = mountPanel();
      draw();
    }
  }
  showMethodology(false);
  return {
    showMethodology,
    useMethodInspector,
    destroy() {
      showMethodology(false);
      narrow.removeEventListener("change", positionOutline);
      page.append(heading, body);
      void unmount(navigation);
    },
  };
}
