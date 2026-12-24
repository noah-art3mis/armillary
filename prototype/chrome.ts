import { element as $ } from "../web/elements.ts";

import original from "./assets/original.svg?raw";
import horizon from "./assets/horizon.svg?raw";

$("theme").onchange = () =>
  document.body.classList.toggle(
    "antares",
    $<HTMLSelectElement>("theme").value === "Antares",
  );
function applyLogo() {
  $("symbol").innerHTML =
    $<HTMLSelectElement>("logo").value === "Original" ? original : horizon;
}
$("logo").onchange = applyLogo;
applyLogo();
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries)
    document.documentElement.style.setProperty(
      target.matches("header") ? "--header-height" : "--tools-height",
      (target as HTMLElement).offsetHeight + "px",
    );
});
observer.observe(document.querySelector("header")!);
observer.observe(document.querySelector(".graph-controls")!);
