import { readFileSync } from "node:fs";

const pages = new Map([
  ["https://index.example.org/old", "<p>2026.2 – Mestrado – MAR610 Ana</p>"],
  [
    "https://mare.example.org/office",
    '<a href="https://sites.example.org/students">Portal do aluno</a>',
  ],
  [
    "https://sites.example.org/students",
    '<a href="/catalog">Disciplinas</a><a href="/grid">Horários</a>',
  ],
  [
    "https://sites.example.org/catalog",
    "<p>Catálogo de disciplinas – MAR200 Física, MAR731 Dados, MAR810 Grafos</p>",
  ],
  [
    "https://sites.example.org/grid",
    `<h1>Prévia 2027.1</h1>
    <a href="/notice.pdf">Circular</a>
    <iframe data-src="https://sheets.example.org/embed"></iframe>
    <a href="https://sheets.example.org/schedule.xlsx">Baixar planilha</a>
    <a href="https://sheets.example.org/view?gid=31">Mestrado</a>
    <a href="https://sheets.example.org/view?gid=62">Doutorado</a>`,
  ],
  [
    "https://sheets.example.org/embed",
    '<a href="/view?gid=31">Mestrado</a><a href="/view?gid=62">Doutorado</a>',
  ],
  [
    "https://sheets.example.org/view?gid=31",
    `<h1>Prévia 2027.1 – Mestrado</h1><table>
    <tr><td>2</td><td>MAR731</td><td>Iara</td><td>Dados</td></tr>
    <tr><td>3</td><td>MAR731</td><td>Bento</td><td>Dados</td></tr>
    <tr><td>4</td><td>MAR799</td><td>Iara</td><td>Pesquisa</td></tr></table>`,
  ],
  [
    "https://sheets.example.org/view?gid=62",
    `<h1>Prévia 2027.1 – Doutorado</h1><table>
    <tr><td>2</td><td>MAR810</td><td>Eva</td><td>Grafos</td></tr>
    <tr><td>3</td><td>MAR898</td><td>Eva</td><td>Estágio</td></tr></table>`,
  ],
]);

export async function frozen(url: string) {
  const html = pages.get(url);
  if (html !== undefined) return { mime: "text/html", body: Buffer.from(html) };
  const file = new Map([
    ["https://sites.example.org/notice.pdf", ["notice.pdf", "application/pdf"]],
    [
      "https://sheets.example.org/schedule.xlsx",
      [
        "schedule.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ],
    ],
  ]).get(url);
  if (!file) throw Error("Outside frozen collection");
  return {
    mime: file[1],
    body: readFileSync(new URL(file[0], import.meta.url)),
  };
}
