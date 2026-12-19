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
  document.querySelector(".report-sheet").scrollTop = 0;
};
$("report").addEventListener("click", (event) => {
  if (event.target !== report) return;
  const r = report.getBoundingClientRect();
  if (
    event.clientX < r.left ||
    event.clientX > r.right ||
    event.clientY < r.top ||
    event.clientY > r.bottom
  )
    report.close();
});
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries)
    document.documentElement.style.setProperty(
      target.matches("header") ? "--header-height" : "--tools-height",
      target.offsetHeight + "px",
    );
});
observer.observe(document.querySelector("header"));
observer.observe(document.querySelector(".graph-controls"));
$("dismiss-report").onclick = $("close-report").onclick = () => report.close();
$("copy-report").onclick = async () => {
  const text = Array.from(
    report.querySelector(".report-sheet").querySelectorAll("h3, small, p"),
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

export { report };
