<script lang="ts" module>
  export type IconName = 'play' | 'pause' | 'stop' | 'cancel' | 'edit' | 'dish';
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
  {:else if name === 'edit'}
    <path
      d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path d="M13.5 7l3.5 3.5" stroke="currentColor" stroke-width="2" />
  {:else if name === 'dish'}
    <!-- Cloche on a plate: placeholder for recipes without a picture. -->
    <path
      d="M4 16.5a8 8 0 0 1 16 0z"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path d="M2.5 19h19" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    <circle cx="12" cy="7" r="1.3" fill="currentColor" />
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
