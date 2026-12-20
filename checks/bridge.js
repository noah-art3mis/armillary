import {
  AppBridge,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps/app-bridge";
const frame = document.querySelector("iframe");
const bridge = new AppBridge(
  null,
  { name: "Armillary test host", version: "1" },
  { serverTools: {}, openLinks: {} },
);
const get = async (path) => (await fetch(path)).json();
bridge.oninitialized = async () => {
  const result = await get("start");
  await bridge.sendToolInput({
    arguments: { session: result.structuredContent.session },
  });
  await bridge.sendToolResult(result);
};
bridge.onopenlink = async ({ url }) => {
  document.body.dataset.link = url;
  if (document.body.dataset.deny) return { isError: true };
  return {};
};
bridge.oncalltool = async ({ name, arguments: args }) => {
  if (name !== "read_graph") throw Error("Unexpected tool");
  return get("read?after=" + args.after);
};
for (const button of document.querySelectorAll("button"))
  button.onclick = async () => {
    const buttons = document.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    const { done } = await get(button.id);
    if (!done) buttons.forEach((b) => (b.disabled = false));
  };
bridge
  .connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow))
  .then(() => (frame.src = "view"));
