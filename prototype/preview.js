// The preview never selects a node or steals focus from the workbench.
export function nodePreview(detail, render) {
  let timer;
  function clear() {
    clearTimeout(timer);
    if (!detail.inert) return;
    detail.hidden = true;
    detail.inert = false;
    delete detail.dataset.above;
  }
  function bind(records) {
    for (const id of Object.keys(records)) {
      const node = document.getElementById("node-" + id);
      node.onpointerenter = (e) => {
        if (
          e.pointerType === "touch" ||
          e.buttons ||
          !detail.hidden ||
          document.querySelector("#skip:not([hidden]),:modal")
        )
          return;
        timer = setTimeout(() => {
          if (
            !node.isConnected ||
            !detail.hidden ||
            document.querySelector(":modal")
          )
            return;
          detail.inert = true;
          detail.dataset.above = node.dataset.below === "false";
          render(id);
        }, 550);
      };
      node.onpointerleave = clear;
      node.addEventListener("pointerdown", clear);
    }
  }
  return { clear, bind };
}
