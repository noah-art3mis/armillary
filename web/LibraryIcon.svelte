<script lang="ts">
  let { size = 18 }: { size?: number } = $props();
</script>

<svg
  viewBox="0 0 24 24"
  width={size}
  height={size}
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  aria-hidden="true"
>
  <rect x="2" y="4" width="20" height="5" rx="1" />
  <path
    stroke-linecap="round"
    d="M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 13h6"
  />
</svg>
