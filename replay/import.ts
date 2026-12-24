import { readCode } from "./share.ts";
import type { Archive } from "./archive.ts";
import { loadArchive } from "./archive.ts";
export function installImport(
  show: (archive: Archive) => void | Promise<void>,
) {
  const code = document.querySelector<HTMLTextAreaElement>("#import-code")!;
  code.form!.onsubmit = async (event) => {
    event.preventDefault();
    let restored;
    try {
      restored = await readCode(code.value);
    } catch {
      document.getElementById("import-error")!.textContent =
        "Invalid or incomplete code. Ask for a fresh copy or the JSON file.";
      return;
    }
    code.value = "";
    await show(restored);
  };
  const file = document.querySelector<HTMLInputElement>("#archive-file")!;
  document.getElementById("open-json")!.onclick = () => file.click();
  file.onchange = async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    file.value = "";
    let restored;
    try {
      restored = loadArchive(JSON.parse(await chosen.text()));
    } catch {
      document.getElementById("import-error")!.textContent =
        "Couldn’t open this investigation. Check the file and its version.";
      return;
    }
    await show(restored);
  };
}
