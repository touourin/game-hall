<script setup lang="ts">
import { computed } from 'vue'
import type { ArcadeGameKey } from '../types/arcade'
import { gameCover } from '../gameCover'

const props = withDefaults(defineProps<{
  gameKey: ArcadeGameKey
  compact?: boolean
}>(), { compact: false })

const artwork = computed(() => gameCover(props.gameKey))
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
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  overflow: hidden;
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
}
:root[data-theme="console"] .game-card-art img { image-rendering: pixelated; }

.game-card-art-fallback {
  width: 44px;
  aspect-ratio: 1;
  border: 1px solid var(--accent);
  transform: rotate(45deg);
  box-shadow: 0 0 24px color-mix(in srgb, var(--accent) 24%, transparent);
}

.game-card-art--compact {
  width: 64px;
  flex: 0 0 64px;
}

.game-card-art--compact .game-card-art-fallback {
  width: 25px;
}

@media (max-width: 680px) {
  .game-card-art--compact {
    width: 56px;
    flex-basis: 56px;
  }
}
</style>
