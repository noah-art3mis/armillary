import { App } from "@modelcontextprotocol/ext-apps";
import { receive } from "./view.js";
const app = new App({ name: "Armillary", version: "1.0.0" });
let active;
const status = document.querySelector(".case [role=status]");
function disconnected() {
  status.textContent =
    "Graph disconnected. Ask in chat to reopen this investigation.";
}
async function follow({ session, restored }, signal) {
  let after = 0;
  while (!signal.aborted) {
    const result = await app.callServerTool(
      { name: "read_graph", arguments: { session, after } },
      { signal },
    );
    if (signal.aborted) return;
    if (result.isError || !result.structuredContent)
      throw Error("Graph unavailable");
    const { events, cursor } = result.structuredContent;
    for (const event of events) {
      receive({ ...event, restored: restored && after === 0 });
      if (event.type === "report") return;
    }
    after = cursor;
  }
}
app.ontoolresult = ({ structuredContent: input }) => {
  if (!input?.session) {
    disconnected();
    return;
  }
  active?.abort();
  active = new AbortController();
  const { signal } = active;
  follow(input, signal).catch(() => {
    if (!signal.aborted) disconnected();
  });
};
app.onteardown = async () => {
  active?.abort();
  return {};
};
window.addEventListener("pagehide", () => active?.abort());
document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (
    !link ||
    !/^https?:$/.test(link.protocol) ||
    link.getAttribute("href").startsWith("#")
  )
    return;
  event.preventDefault();
  const hint = document.createElement("span");
  hint.setAttribute("role", "status");
  hint.textContent = "Copy the source link to open it in your browser.";
  const warn = () => {
    if (link.nextElementSibling?.textContent !== hint.textContent)
      link.after(hint);
  };
  app.openLink({ url: link.href }).then(({ isError }) => {
    if (isError) warn();
  }, warn);
});
app.connect().catch(disconnected);
