import type { Investigation, ReplayFrame } from "./workspace.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import type { assessment } from "../projections/assessment.ts";
import type { investigationSheet } from "./panels.ts";
import type { installDrawers } from "../prototype/drawers.js";
export type View = Investigation | ReplayFrame;
export type Selection = string | null | undefined;
export type Sheet = ReturnType<typeof investigationSheet>;
export type Drawers = ReturnType<typeof installDrawers>;
export type Workbench = {
  readonly snapshot: ReturnType<typeof assessment>;
  current(): View;
  selection(): Selection;
  byId(id: Selection): InvestigationEvent | undefined;
  numberFor(id: string): string;
};
