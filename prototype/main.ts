import "../ui/theme.css";
import { mount, unmount } from "svelte";
import Standalone from "./Standalone.svelte";
import { showReplay } from "../replay/mount.ts";
const standalone = mount(Standalone, {
  target: document.body,
  props: {
    async show(data) {
      const logo =
        document.querySelector<HTMLSelectElement>("#logo")?.value === "Horizon"
          ? "Horizon"
          : "Original";
      await unmount(standalone);
      document.body.dataset.offline = "";
      showReplay(data, logo);
    },
  },
});
