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

export { report };
