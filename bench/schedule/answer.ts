import { z } from "zod";

const text = z.string();
const scheduleRow = z.object({
  track: text,
  code: text,
  teacher: text,
  url: text.nullable(),
  locator: text.nullable(),
  quote: text.nullable(),
});
export const scheduleAnswer = z.object({
  term: text,
  status: z.enum(["provisional", "confirmed", "unresolved"]),
  rows: z.array(scheduleRow),
});
const submittedText = text.trim().nonempty();
const submittedRow = scheduleRow.extend({
  track: submittedText,
  code: submittedText,
  teacher: submittedText,
  url: submittedText.nullable(),
  locator: submittedText.nullable(),
  quote: submittedText.nullable(),
});
export const scheduleSubmission = scheduleAnswer.extend({
  term: submittedText,
  rows: z.array(submittedRow),
});
const keyRow = scheduleRow.extend({ url: text, locator: text, quote: text });
export const scheduleKey = scheduleAnswer.extend({
  status: text,
  rows: z.array(keyRow),
  probes: z
    .record(z.string(), z.object({ source: text, target: text }))
    .optional(),
});
export type ScheduleAnswer = z.infer<typeof scheduleAnswer>;
export type ScheduleKey = z.infer<typeof scheduleKey>;
