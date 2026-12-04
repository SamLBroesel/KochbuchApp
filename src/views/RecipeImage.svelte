<script lang="ts">
  import Icon from './Icon.svelte';

  /** The picture of a recipe, or a placeholder (plate with cloche) if it has none. Fills its box. */
  let { url, alt = '' }: { url: string | undefined; alt?: string } = $props();
</script>

{#if url}
  <img class="picture" src={url} {alt} loading="lazy" decoding="async" />
{:else}
  <span class="picture placeholder" aria-hidden="true"><Icon name="dish" /></span>
{/if}

<style>
  .picture {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: inherit;
  }

  .placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #2a2a2a;
    color: #666;
    font-size: 2.2rem;
  }
</style>
