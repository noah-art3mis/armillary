export function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error("Missing #" + id);
  return el as T;
}
