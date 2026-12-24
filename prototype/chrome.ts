export type Logo = "Original" | "Horizon";

// These variables resize the observed map and notes. Publish the new heights
// outside the observer delivery cycle so sibling observers see a settled layout.
export function trackHeight(
  element: HTMLElement,
  host: HTMLElement,
  property: string,
) {
  let frame: number | undefined;
  function measure() {
    frame = undefined;
    host.style.setProperty(property, element.getBoundingClientRect().height + "px");
  }
  measure();
  const observer = new ResizeObserver(() => {
    if (frame === undefined) frame = requestAnimationFrame(measure);
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}

export function observeChrome() {
  const root = document.documentElement;
  const stopHeader = trackHeight(
    document.querySelector<HTMLElement>("header")!,
    root,
    "--header-height",
  );
  const stopTools = trackHeight(
    document.querySelector<HTMLElement>(".graph-controls")!,
    root,
    "--tools-height",
  );
  return () => {
    stopHeader();
    stopTools();
  };
}
