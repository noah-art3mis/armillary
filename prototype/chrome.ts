import { element as $ } from "../web/elements.ts";

import original from "./assets/original.svg?raw";
import horizon from "./assets/horizon.svg?raw";

export type Logo = "Original" | "Horizon";

export function mountChrome(initialLogo?: Logo) {
  const theme = $<HTMLSelectElement>("theme");
  const logo = $<HTMLSelectElement>("logo");
  theme.value = document.body.classList.contains("antares")
    ? "Antares"
    : "Polaris";
  if (initialLogo) logo.value = initialLogo;
  theme.onchange = () =>
    document.body.classList.toggle("antares", theme.value === "Antares");
  function applyLogo() {
    $("symbol").innerHTML = logo.value === "Original" ? original : horizon;
  }
  logo.onchange = applyLogo;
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
  return () => {
    observer.disconnect();
    theme.onchange = null;
    logo.onchange = null;
  };
}
