export type Logo = "Original" | "Horizon";

export function observeChrome() {
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries)
      document.documentElement.style.setProperty(
        target.matches("header") ? "--header-height" : "--tools-height",
        (target as HTMLElement).offsetHeight + "px",
      );
  });
  observer.observe(document.querySelector("header")!);
  observer.observe(document.querySelector(".graph-controls")!);
  return () => observer.disconnect();
}
