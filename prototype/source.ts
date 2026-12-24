import type { LinkedNode } from "./linked-data.ts";
import { element as $ } from "../web/elements.ts";

import { investigation } from "../semantics.js";

export function sourceGraph(
  text: string,
  images: string[],
  { date, place }: { date?: string; place?: string } = {},
) {
  if (!text.trim() && !images.length) return null;
  const data = investigation(text, "S1");
  const root: LinkedNode = data.root;
  const graph = data.graph;
  if (date) root["schema:temporalCoverage"] = date;
  if (place)
    root["schema:spatialCoverage"] = {
      "@type": "schema:Place",
      "schema:name": place,
    };
  const links = [];
  for (const token of text.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
    const url = token.replace(/[.,!?;]+$/, "");
    if (!URL.canParse(url)) continue;
    const link = new URL(url);
    if (!link.username && !link.password) links.push(link.href);
  }
  root["schema:url"] = [...new Set(links)];
  root["schema:image"] = images.map((data) => ({
    "@type": "schema:ImageObject",
    "schema:contentUrl": data,
  }));
  return graph;
}

export function installSources() {
  const input = $<HTMLTextAreaElement>("source-text"),
    editor = $<HTMLFormElement>("source-form"),
    attachments = $("attachments");
  const dialog = $<HTMLDialogElement>("source-dialog");
  $("source-toggle").onclick = () => dialog.showModal();
  $("source-close").onclick = () => dialog.close();
  const pending = new Set<HTMLElement>();
  let download: string | undefined;
  function attach(file: File) {
    if (!file) return;
    const image = new Image();
    image.alt = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "close";
    remove.setAttribute("aria-label", "Remove image");
    const figure = document.createElement("figure");
    figure.append(image, remove);
    attachments.append(figure);
    const reader = new FileReader();
    const done = () => {
      pending.delete(figure);
      $<HTMLButtonElement>("add-source").disabled = !!pending.size;
    };
    remove.onclick = () => {
      figure.remove();
      done();
    };
    const failed = () => {
      if (!figure.isConnected) return;
      figure.remove();
      done();
      $("source-error").textContent = "This image could not be opened.";
    };
    pending.add(figure);
    $<HTMLButtonElement>("add-source").disabled = true;
    reader.onerror = image.onerror = failed;
    image.onload = done;
    reader.onload = () => {
      image.src = reader.result as string;
    };
    if (!file.type.startsWith("image/")) failed();
    else reader.readAsDataURL(file);
  }
  const picker = $<HTMLInputElement>("source-images");
  picker.onchange = () => {
    for (const file of picker.files!) attach(file);
    picker.value = "";
  };
  editor.onpaste = (e) => {
    if (e.clipboardData?.files.length) insert(e, e.clipboardData);
  };
  editor.ondragover = (e) => e.preventDefault();
  editor.ondrop = (e) => insert(e, e.dataTransfer!);
  function insert(e: Event, transfer: DataTransfer) {
    e.preventDefault();
    for (const file of transfer.files) attach(file);
    const text = transfer.getData("text/plain");
    if (text)
      input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
  }
  editor.onsubmit = (event) => {
    event.preventDefault();
    const images = [...attachments.querySelectorAll("img")];
    const date = $<HTMLInputElement>("source-date").value,
      place = $<HTMLInputElement>("source-place").value.trim();
    const graph = sourceGraph(
      input.value,
      images.map((img) => img.src),
      { date, place },
    );
    if (!graph) {
      $("source-error").textContent = "Add text, a link or an image.";
      return;
    }

    $("source-copy").textContent = input.value;
    $("source-links").replaceChildren();
    for (const url of (graph["@graph"][0] as LinkedNode)[
      "schema:url"
    ] as string[]) {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = url;
      link.target = "_blank";
      link.rel = "noreferrer";
      $("source-links").append(link);
    }
    $("source-photos").replaceChildren(...images.map((img) => img.cloneNode()));
    if (download) URL.revokeObjectURL(download);
    download = URL.createObjectURL(
      new Blob([JSON.stringify(graph, null, 2)], {
        type: "application/ld+json",
      }),
    );
    $<HTMLAnchorElement>("source-download").href = download;
    $("source-context").textContent =
      (date || "Unknown date") + " · " + (place || "Unknown place");
    $("source-error").textContent = "";
    dialog.close();
    editor.reset();
    attachments.replaceChildren();
    $("custom-source").dataset.route = "#source/" + crypto.randomUUID();
    location.hash = $("custom-source").dataset.route!;
  };
}
