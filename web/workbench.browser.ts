// Run against a populated local airport case in a disposable browser.
import type { Page } from "playwright-core";
import { caseNavigation } from "./browser/workbench-case-navigation.ts";
import { responsiveLayout } from "./browser/workbench-responsive-layout.ts";
import { inspectEvidence } from "./browser/workbench-inspect-evidence.ts";
import { reportAndReplay } from "./browser/workbench-report-and-replay.ts";
import { timelineAndMotion } from "./browser/workbench-timeline-and-motion.ts";
import { archiveUpdates } from "./browser/workbench-archive-updates.ts";
export default async (page: Page) => {
  await caseNavigation(page);
  await responsiveLayout(page);
  await inspectEvidence(page);
  await reportAndReplay(page);
  await timelineAndMotion(page);
  await archiveUpdates(page);
  return "Workbench passed";
};
