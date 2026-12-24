import type { Investigation, ReplayFrame } from "./workspace.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import type { assessment } from "../projections/assessment.ts";
import type InvestigationSheet from "./InvestigationSheet.svelte";
export type View = Investigation | ReplayFrame;
export type Selection = string | null | undefined;
export type Sheet = ReturnType<typeof InvestigationSheet>;
export type Workbench = {
  readonly snapshot: ReturnType<typeof assessment>;
  current(): View;
  selection(): Selection;
  byId(id: Selection): InvestigationEvent | undefined;
  numberFor(id: string): string;
};
