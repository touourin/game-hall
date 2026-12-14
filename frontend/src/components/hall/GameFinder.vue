<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, Search } from '@lucide/vue'
import { GAME_CATALOG, isSoloGameKey } from '../../gameCatalog'
import { buildGameCategories, type GameCategoryId } from '../../gameCategories'
import type { GameCatalogItem } from '../../types/arcade'
import GameCardArtwork from '../GameCardArtwork.vue'
import BaseModal from '../ui/BaseModal.vue'

const props = defineProps<{ multiplayer?: boolean }>()
defineEmits<{ close: []; select: [game: GameCatalogItem] }>()

const categories = computed(() => buildGameCategories(GAME_CATALOG)
  .filter(cat => !props.multiplayer || cat.games.some(game => !isSoloGameKey(game.key))))
const selected = ref<GameCategoryId | null>(null)
const query = ref('')
const list = ref<HTMLElement>()
watch([query, selected], () => {
  if (list.value) list.value.scrollTop = 0
})
const results = computed(() => {
  const games = categories.value.find(({ id }) => id === selected.value)?.games ?? GAME_CATALOG
  const term = query.value.trim().toLowerCase()
  return games.filter(game =>
    (!props.multiplayer || !isSoloGameKey(game.key)) && game.name.toLowerCase().includes(term),
  )
})
</script>

<template>
  <BaseModal
    :title="multiplayer ? '选择多人游戏' : '游戏库'" panel-class="hall-finder"
    close-label="关闭游戏库" @close="$emit('close')"
  >
    <div class="filters">
      <label>
        <Search :size="18" />
        <input v-model="query" type="search" aria-label="搜索游戏" placeholder="按游戏名称搜索" />
      </label>
      <div class="kinds">
        <button type="button" :aria-pressed="!selected" @click="selected = null">全部</button>
        <button
          v-for="cat in categories" :key="cat.id" type="button"
          :aria-pressed="selected === cat.id" @click="selected = cat.id"
        >{{ cat.name }}</button>
      </div>
    </div>
    <div v-if="results.length" ref="list" class="results">
      <button v-for="game in results" :key="game.key" type="button" @click="$emit('select', game)">
        <GameCardArtwork compact :game-key="game.key" />
        <span>{{ game.name }}<small>{{ game.players }} · {{ game.category }}</small></span>
        <ChevronRight :size="16" />
      </button>
    </div>
    <p v-else role="status">没有匹配的游戏</p>
  </BaseModal>
</template>

<style scoped>
:global(.modal-card.hall-finder) { width: min(760px, 100%);
  text-align: left; display: grid; grid-template-rows: auto auto minmax(0,1fr);
  height: min(780px, 90dvh); }
.filters { padding-block: 12px; }
label {
  display: flex; align-items: center; gap: 10px; padding: 0 12px;
  color: var(--muted); background: var(--surface-inset); border: 1px solid var(--line); border-radius: 12px;
}
label:focus-within { border-color: var(--accent); }
input { min-width: 0; width: 100%; height: 46px; border: 0; background: none; color: var(--text); font-size: 16px; }
.kinds { display: flex; flex-wrap: wrap; margin-top: 8px; gap: 4px; }
button { cursor: pointer; border: 0; min-height: 44px; border-radius: 10px; }
.kinds button { background: transparent; color: var(--text-soft); font-size: 13px; padding: 0 10px; }
.kinds button[aria-pressed=true] { background: var(--text); color: var(--primary-text); }
.results { overflow-y: auto; overscroll-behavior: contain; align-content: start; display: grid; grid-auto-rows: max-content; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 9px; }
.results button {
  display: flex; gap: 12px; align-items: center; padding: 9px 12px; min-height: 80px;
  text-align: left; font-size: 15px; font-weight: 600; background: var(--surface-soft);
}
.results button:hover { background: var(--surface-raised); }
.results small { display: block; color: var(--muted); font-weight: 450; font-size: 12px; margin-top: 4px; }
.results svg { margin-left: auto; flex: none; color: var(--muted); }
@media (max-width: 660px) {
  .results { grid-template-columns: 1fr; }
  .kinds { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; }
  .kinds button { padding: 0; font-size: 12px; }
}
@media (max-height: 500px) {
  .kinds { display: flex; overflow-x: auto; flex-wrap: nowrap; }
  .kinds button { flex-shrink: 0; padding: 0 8px; }
  .filters { padding-block: 4px; }
  :global(.modal-card.hall-finder) { padding-block: 10px; }
}
</style>
