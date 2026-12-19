import { readFileSync } from "node:fs";
import { project } from "./semantics.js";

const session = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify(project(session), null, 2));
