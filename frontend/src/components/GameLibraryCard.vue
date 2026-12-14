<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { GameCatalogEntry } from '../gameCatalog'
import GameCardArtwork from './GameCardArtwork.vue'

defineProps<{
  game: GameCatalogEntry
  roomCount?: number
}>()

defineEmits<{ select: [] }>()
</script>

<template>
  <button
    type="button" class="game-card game-library-card"
    :aria-label="`打开${game.name}`" @click="$emit('select')"
  >
    <GameCardArtwork :game-key="game.key" />
    <span class="game-library-copy">
      <strong>{{ game.name }}</strong>
      <span class="game-library-meta">
        {{ game.players }}<template v-if="roomCount"> · {{ roomCount }} 个房间</template>
      </span>
      <small>{{ game.description }}</small>
    </span>
    <ChevronRight :size="18" />
  </button>
</template>

<style scoped>
.game-library-card {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 19px 16px 16px;
  border: none;
  border-radius: 20px;
  color: var(--text);
  background: var(--surface-primary);
  box-shadow: var(--hall-card-shadow);
  text-align: left;
  cursor: pointer;
}
.game-library-card :deep(.game-card-art) {
  flex: 0 0 clamp(78px, 7vw, 94px);
  min-height: 0;
  aspect-ratio: 1;
  border-radius: 20%;
}
.game-library-copy { display: grid; gap: 5px; min-width: 0; }
.game-library-copy > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
strong { font-size: 18px; font-weight: 620; }
.game-library-meta, small { color: var(--muted); font-size: 13px; }
svg { color: var(--muted); margin-left: auto; flex: none; }
@media (hover: hover) {
  .game-library-card:hover { background: var(--surface-strong); }
}
@media (max-width: 679px) {
  .game-library-card { padding: 12px; gap: 13px; border-radius: 16px; }
  .game-library-card :deep(.game-card-art) { flex-basis: 68px; }
  .game-library-copy { gap: 3px; }
  strong { font-size: 16px; }
  .game-library-meta, small { font-size: 12px; }
}
</style>
