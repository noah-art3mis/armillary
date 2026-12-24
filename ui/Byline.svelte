<script lang="ts">
  let { compact = false }: { compact?: boolean } = $props();
</script>

<a
  class={["byline", compact && "max-[760px]:hidden"]}
  href="https://simulacro.tech"
  target="_blank"
  rel="noreferrer"
>
  by simulacro.tech
</a>
