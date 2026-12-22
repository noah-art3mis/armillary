// Only these static paths may enter the graph glyph slot.
const paths = {
  claim: "M3 6h7v7l-4 5H3l3-5H3z M14 6h7v7l-4 5h-3l3-5h-3z",
  question:
    "M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.1 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  instruction: "M3 3l19 9-19 9 3-9z M6 12h15",
  message: "M4 4h16v13H9l-5 4z M8 9h8m-8 4h5",
  source: "M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6m-6 4h5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  finding: "M8 12l3 3 6-7 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  correction: "M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4 M13 21h8",
  report: "M8 5H4v17h16V5h-4 M8 3h8v4H8z M8 12h8m-8 5h6",
  stop: "M8 3h8l5 5v8l-5 5H8l-5-5V8z M9 9h6v6H9z",
  lead: "M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  gap: "M9 3H3v18h6 M15 3h6v18h-6 M8 12h.1m4 0h.1m4 0h.1",
  passage: "M6 4h12v17l-6-4-6 4z M9 9h6m-6 4h4",
  note: "M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8m-8 4h4",
};
export const nodeTypes = Object.keys(paths);
export function icon(type) {
  const path = paths[type] ?? paths.note;
  return (
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/></svg>'
  );
}
