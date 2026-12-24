import { spawnSync } from "node:child_process";
import { test, expect } from "vitest";

test("a container that exits before startup fails the smoke check and is removed before its image", () => {
  const result = spawnSync(
    "bash",
    [
      "-c",
      `
 docker(){
 case "$1" in
 run) echo stopped ;;
 inspect) echo false ;;
 rm) echo container >&2 ;;
 image) echo image >&2 ;;
 esac
 }
 sleep(){ echo "waiting on a dead container" >&2; return 88; }
 source checks/docker-smoke.sh
 `,
    ],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/container\nimage\n$/);
});
