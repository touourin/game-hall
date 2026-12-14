<script setup lang="ts">
import { ChessKnight, Drama, Spade, Trophy, Dices, Shapes } from '@lucide/vue'
import type { GameCategory } from '../gameCategories'

defineProps<{ category: GameCategory; roomCount: number }>()
defineEmits<{ select: [] }>()

const symbols = {
  board: ChessKnight,
  social: Drama,
  cards: Spade,
  solo: Trophy,
  party: Dices,
  community: Shapes,
}
</script>

<template>
  <button
    type="button" class="game-category-card" :aria-label="`查看${category.name}分类`"
    :aria-description="`${category.games.length} 款游戏，${roomCount} 个实时房间`"
    @click="$emit('select')"
  >
    <component :is="symbols[category.id]" aria-hidden="true" :stroke-width="1.65" />
    <span>
      <strong>{{ category.name }}</strong>
      <small>{{ category.games.length }} 款游戏</small>
    </span>
  </button>
</template>

<style scoped>
.game-category-card {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(12px, 1.2vw, 18px);
  min-width: 0;
  min-height: clamp(82px, 7vw, 94px);
  padding: 12px;
  border: none;
  border-radius: 18px;
  background: var(--surface-primary);
  box-shadow: var(--hall-card-shadow);
  text-align: left;
  cursor: pointer;
}
svg { width: 30px; height: 30px; color: var(--text-soft); }
span { display: grid; gap: 4px; }
strong { font-size: 16px; font-weight: 600; }
small { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
@media (hover: hover) {
  .game-category-card:hover { background: var(--surface-strong); }
}
.game-category-card:active { background: var(--surface-elevated); }
@media (max-width: 679px) {
  .game-category-card { min-height: 73px; border-radius: 16px; gap: clamp(10px, 4vw, 19px); }
  svg { width: 26px; height: 26px; }
  strong { font-size: 15px; }
  small { font-size: 12px; }
  span { gap: 2px; }
}
</style>
