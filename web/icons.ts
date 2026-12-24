// Only these static paths may enter the graph glyph slot.
const paths: Record<string, string> = {
  claim: "M3 6h7v7l-4 5H3l3-5H3z M14 6h7v7l-4 5h-3l3-5h-3z",
  question:
    "M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.1 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  instruction: "M3 3l19 9-19 9 3-9z M6 12h15",
  message: "M4 4h16v13H9l-5 4z M8 9h8m-8 4h5",
  source: "M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6m-6 4h5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  finding: "M8 12h8 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  correction: "M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4 M13 21h8",
  report: "M8 5H4v17h16V5h-4 M8 3h8v4H8z M8 12h8m-8 5h6",
  stop: "M8 3h8l5 5v8l-5 5H8l-5-5V8z M9 9h6v6H9z",
  lead: "M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  gap: "M9 3H3v18h6 M15 3h6v18h-6 M8 12h.1m4 0h.1m4 0h.1",
  observation: "M6 4h12v17l-6-4-6 4z",
  assertion: "M3 3h18v14H9l-6 4z M7 8h10 M7 12h7",
  passage: "M6 4h12v17l-6-4-6 4z",
  note: "M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8m-8 4h4",
};
export const nodeTypes = Object.keys(paths);
const actions: Record<string, string> = {
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M12 11v6 M12 7v.2",
  external: "M6 18 18 6M7 6h11v11",
  checked: "M5 12l4 4 10-10",
  pin: "M14 3l7 7-3 1-5 5-1 4-8-8 4-1 5-5z M8 16l-6 6",
  knowledge: "M3 5q4-2 9 1 5-3 9-1v15q-4-2-9 0-5-2-9 0z M12 6v14",
  evidence: "M3 17h18v4H3z M6 10h12v4H6z M9 3h6v4H9z",
  warning: "M12 3 22 21H2z M12 9v5m0 3v.1",
  advanced:
    "M3 7h8m5 0h5M3 17h3m5 0h10 M13.5 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 1 1 0-5 M8.5 14.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 1 1 0-5",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  language:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-5 5-5 15 0 20 5-5 5-15 0-20",
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  delete: "M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",
  play: "M6 4l13 8-13 8z",
  pause: "M8 5v14M16 5v14",
  end: "M5 5h14v14H5z",
  copy: "M9 9h12v12H9z M15 6V3H3v12h3",
  shuffle:
    "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3",
  tokens: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  settings:
    "M3 7h3m6 0h9M3 17h9m6 0h3 M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M18 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  save: "M4 3h12l5 5v13H3V3z M7 3v6h9V3 M7 21v-8h10v8",
  open: "M3 18V5h7l2 3h8v3 M3 19l3-8h16l-3 8z",
  time: "M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13Z M12 5v4l3 2",
  attach:
    "M20 12 11 21a6 6 0 0 1-8-9l10-10a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9",
  budget:
    "M20 8V5H5a2 2 0 0 1 0-4h12v4 M3 3v15a2 2 0 0 0 2 2h15v-5 M22 9h-6a3 3 0 1 0 0 6h6z M16 12h.1",
  provider:
    "M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3",
  connect:
    "M9 15l6-6 M8 10l-4 4a4 4 0 0 0 6 6l4-4 M10 8l4-4a4 4 0 0 1 6 6l-4 4",
};
const findings = {
  supports: "M8 12l3 3 6-7 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  contradicts: "M8 8l8 8M16 8l-8 8 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
};
export function icon(type: string, relation?: string) {
  const finding =
    type === "finding" &&
    (relation === "supports" || relation === "contradicts");
  const path = finding
    ? findings[relation]
    : (paths[type] ?? actions[type] ?? paths.note);
  return (
    "<svg " +
    (finding ? 'data-relation="' + relation + '" ' : "") +
    'viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/></svg>'
  );
}
