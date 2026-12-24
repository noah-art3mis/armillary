import { playwright, runCheck } from "../web/browser/run.ts";

export async function browserSession(
  dir: string,
  url: string,
  name: string,
  file: string,
  expected = "passed",
) {
  const session = "armillary-" + process.pid + "-" + name;
  try {
    await playwright(session, dir, "open", url);
    await runCheck(file, session, { cwd: dir, expected });
    console.log(name + " passed");
  } finally {
    await playwright(session, dir, "close").catch(() => {});
  }
}
