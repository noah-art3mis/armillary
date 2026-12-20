import { readCode } from "./share.js";
import { loadArchive } from "./archive.js";
export function installImport(show) {
  const code = document.getElementById("import-code");
  code.form.onsubmit = async (event) => {
    event.preventDefault();
    let restored;
    try {
      restored = await readCode(code.value);
    } catch {
      document.getElementById("import-error").textContent =
        "Invalid or incomplete code. Ask for a fresh copy or the JSON file.";
      return;
    }
    code.value = "";
    await show(restored);
  };
  const file = document.getElementById("archive-file");
  document.getElementById("open-json").onclick = () => file.click();
  file.onchange = async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    file.value = "";
    let restored;
    try {
      restored = loadArchive(JSON.parse(await chosen.text()));
    } catch {
      document.getElementById("import-error").textContent =
        "Couldn’t open this investigation. Check the file and its version.";
      return;
    }
    await show(restored);
  };
}
