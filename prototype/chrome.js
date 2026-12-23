import "./methodology.js";
import original from "./assets/original.svg";
import horizon from "./assets/horizon.svg";
const $ = (id) => document.getElementById(id);
$("theme").onchange = () =>
  document.body.classList.toggle("antares", $("theme").value === "Antares");
$("logo").onchange = () => {
  $("symbol").innerHTML = $("logo").value === "Original" ? original : horizon;
};
$("logo").onchange();
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries)
    document.documentElement.style.setProperty(
      target.matches("header") ? "--header-height" : "--tools-height",
      target.offsetHeight + "px",
    );
});
observer.observe(document.querySelector("header"));
observer.observe(document.querySelector(".graph-controls"));
