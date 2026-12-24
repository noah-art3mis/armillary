<script lang="ts">
  import { element } from "./elements.ts";

  let {
    id,
    className,
    expanded,
  }: { id: string; className?: string; expanded?: boolean } = $props();

  const omitted = new Set([
    "id",
    "aria-controls",
    "popovertarget",
    "aria-haspopup",
    "hidden",
    "type",
    "class",
  ]);
  const original = $derived(element<HTMLButtonElement>(id));
  const attributes = $derived(
    Object.fromEntries(
      Array.from(original.attributes, ({ name, value }) => [
        name,
        value,
      ]).filter(([name]) => !omitted.has(name)),
    ),
  );
  let toggled = $state<boolean>();
  const pressed = $derived(toggled ?? expanded);
</script>

<button
  {...attributes}
  type="button"
  class={className ?? original.className}
  aria-expanded={pressed ??
    (attributes["aria-expanded"] === "true"
      ? true
      : attributes["aria-expanded"] === "false"
        ? false
        : undefined)}
  onclick={expanded === undefined ? undefined : () => (toggled = !pressed)}
>
  {@html original.innerHTML}
</button>
