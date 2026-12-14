<script setup lang="ts">
import { computed } from 'vue'
import type { GameCatalogItem } from '../types/arcade'
import { currentScheme } from '../theme'
import { gameRegistration } from '../game-platform/registry'

const props = withDefaults(defineProps<{
  gameKey: GameCatalogItem['key']
  compact?: boolean
}>(), { compact: false })

const artwork = computed(() => {
  const variants = gameRegistration(props.gameKey)?.catalog.artwork
  if (!variants) return null

  return variants[currentScheme.value] ?? variants.dark
})
</script>

<template>
  <span
    class="game-card-art"
    :class="[`art-${gameKey}`, { 'game-card-art--compact': props.compact }]"
    aria-hidden="true"
  >
    <img
      v-if="artwork"
      :src="artwork"
      alt=""
      width="768"
      height="768"
      loading="lazy"
      decoding="async"
    >
    <span v-else class="game-card-art-fallback" />
  </span>
</template>

<style scoped>
.game-card-art {
  position: relative;
  width: 100%;
  min-height: 114px;
  display: grid;
  place-items: center;
  overflow: hidden;
  --card-tone: var(--text-soft);
  border-radius: 13px;
  background: var(--surface-inset);
  isolation: isolate;
}

.game-card-art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 1;
  transform: scale(1.002);
  transition: transform .55s cubic-bezier(.2, .8, .2, 1);
}

.game-card-art-fallback {
  width: 44px;
  aspect-ratio: 1;
  border: 1px solid var(--card-tone);
  transform: rotate(45deg);
  box-shadow: 0 0 24px color-mix(in srgb, var(--card-tone) 24%, transparent);
}

.game-card-art--compact {
  width: 64px;
  min-height: 64px;
  flex: 0 0 64px;
}

.game-card-art--compact .game-card-art-fallback {
  width: 25px;
}

:global(.game-library-card:hover) .game-card-art img {
  transform: scale(1.035);
}

@media (max-width: 680px) {
  .game-card-art { min-height: 92px; }
  .game-card-art--compact {
    width: 56px;
    min-height: 56px;
    flex-basis: 56px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-card-art img { transition: none; }
}
</style>
