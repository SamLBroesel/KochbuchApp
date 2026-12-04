<script lang="ts" module>
  export type IconName = 'play' | 'pause' | 'stop' | 'cancel';
</script>

<script lang="ts">
  /**
   * Player-style symbols as inline SVG, so they look the same on every device
   * (Unicode ⏸/⏹ turn into colourful emoji on Android).
   */
  let { name }: { name: IconName } = $props();
</script>

<svg class="icon {name}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  {#if name === 'play'}
    <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
  {:else if name === 'pause'}
    <rect x="5.5" y="4.5" width="4.5" height="15" rx="1" fill="currentColor" />
    <rect x="14" y="4.5" width="4.5" height="15" rx="1" fill="currentColor" />
  {:else if name === 'stop'}
    <rect x="5" y="5" width="14" height="14" rx="1.5" fill="currentColor" />
  {:else}
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5" />
    <path d="M6 18L18 6" stroke="currentColor" stroke-width="2.5" />
  {/if}
</svg>

<style>
  .icon {
    width: 1.4em;
    height: 1.4em;
    display: block;
  }

  .cancel {
    color: var(--danger);
  }
</style>
