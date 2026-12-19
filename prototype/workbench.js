import original from "./assets/original.svg";
import horizon from "./assets/horizon.svg";
const $ = (id) => document.getElementById(id);
$("theme").onchange = () =>
  document.body.classList.toggle("antares", $("theme").value === "Antares");
$("logo").onchange = () => {
  $("symbol").innerHTML = $("logo").value === "Original" ? original : horizon;
};
$("logo").onchange();
const report = $("report");
$("open-report").onclick = () => {
  $("copy-status").textContent = "";
  $("menu").hidePopover();
  report.showModal();
};
$("close-report").onclick = () => report.close();
$("copy-report").onclick = async () => {
  const text = Array.from(
    report.querySelectorAll("h3, small, p"),
    (el) => el.innerText,
  ).join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = "Copied";
  } catch {
    $("copy-status").textContent =
      "Couldn’t copy. Select and copy the report text manually.";
  }
};

const sidebar = $("notes");
const notesToggle = $("notes-toggle");
const compact = matchMedia("(max-width: 959px)");
function syncNotesFocus() {
  const covered = compact.matches && !sidebar.hidden;
  document.querySelector(".left").inert = covered;
  if (covered) $("notes-close").focus({ preventScroll: true });
}
compact.addEventListener("change", syncNotesFocus);
function showNotes(open, restoreFocus = false) {
  sidebar.hidden = sidebar.inert = !open;
  notesToggle.setAttribute("aria-expanded", open);
  syncNotesFocus();
  if (!open) preview();
  if (restoreFocus) notesToggle.focus();
}
notesToggle.onclick = () => showNotes(sidebar.hidden);
$("notes-close").onclick = () => showNotes(false, true);
document.addEventListener("pointerdown", (event) => {
  if (
    compact.matches &&
    !sidebar.hidden &&
    !sidebar.contains(event.target) &&
    !notesToggle.contains(event.target)
  )
    showNotes(false);
});
function preview(chip) {
  const last = document.querySelector(".point.preview");
  if (chip && last === $("node-" + chip.dataset.node)) return;
  last?.classList.remove("preview");
  if (chip) $("node-" + chip.dataset.node).classList.add("preview");
}
sidebar.onpointermove = sidebar.onpointerover = (event) => {
  const target = event.target;
  preview(
    target.closest(".chip") || target.closest(".entry")?.querySelector(".chip"),
  );
};
sidebar.onpointerleave = () =>
  preview(sidebar.querySelector(".chip:focus-visible"));
sidebar.addEventListener("focusin", (event) =>
  preview(event.target.closest(".chip")),
);
sidebar.addEventListener("focusout", () => preview());
document.querySelector(".map").addEventListener("focusin", () => preview());

export { sidebar, compact, showNotes, report, notesToggle };
