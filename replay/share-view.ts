import { shareCode, linkFor } from "./share.ts";
import type { Archive } from "./archive.ts";
import type { Translate } from "./step-text.ts";

export function installShare(
  button: HTMLElement,
  dialog: HTMLDialogElement,
  data: Archive,
  t: Translate,
) {
  const field = dialog.querySelector("textarea")!,
    status = dialog.querySelector("output")!;
  const codeButton = dialog.querySelector<HTMLButtonElement>("#copy-code")!,
    linkButton = dialog.querySelector<HTMLButtonElement>("#copy-link")!;
  const warning =
    "Anyone with the link can read the entire investigation, including searches and notes.";
  button.hidden = false;
  button.querySelector("span")!.textContent = t("Share");
  dialog.querySelector("h3")!.textContent = t("Share");
  dialog.querySelector("p")!.textContent = t(warning);
  codeButton.textContent = t("Copy code");
  linkButton.textContent = t("Copy link");
  dialog.querySelector("[value=close]")!.textContent = t("Dismiss");
  button.onclick = async () => {
    const code = await shareCode(data);
    const link = linkFor(code, "https://noah-art3mis.github.io/armillary/");
    status.textContent = "";
    field.value = code;
    dialog.showModal();
    async function copy(text: string) {
      field.value = text;
      field.select();
      status.textContent = "";
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = t("Copied");
      } catch {
        field.focus();
        field.select();
      }
    }
    codeButton.onclick = () => copy(code);
    linkButton.onclick = () => copy(link);
  };
}
