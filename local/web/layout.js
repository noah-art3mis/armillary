export function bindLayout(button, current, apply) {
  function show(view) {
    button.firstElementChild.setAttribute(
      "aria-hidden",
      String(view !== "Pyramid"),
    );
    button.lastElementChild.setAttribute(
      "aria-hidden",
      String(view !== "Constellation"),
    );
  }
  show(current);
  button.onclick = () => {
    current = current === "Pyramid" ? "Constellation" : "Pyramid";
    apply(current);
    show(current);
  };
}
