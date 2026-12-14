<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, PackageOpen } from '@lucide/vue'
import type { GameCatalogEntry } from '../gameCatalog'
import {
  buildGameCategories,
  type GameCategory,
  type GameCategoryId,
} from '../gameCategories'
import GameCategoryCard from './GameCategoryCard.vue'
import GameLibraryCard from './GameLibraryCard.vue'
import BackNavigationButton from './BackNavigationButton.vue'

const props = defineProps<{
  games: readonly GameCatalogEntry[]
  roomCounts: Readonly<Record<string, number>>
}>()

const emit = defineEmits<{
  browse: []
  select: [game: GameCatalogEntry]
}>()

const activeCategoryId = defineModel<GameCategoryId | null>('categoryId', { default: null })
const categories = computed(() => buildGameCategories(props.games))
const activeCategory = computed(() => (
  categories.value.find((category) => category.id === activeCategoryId.value) ?? null
))
function categoryRoomCount(category: GameCategory): number {
  return category.games.reduce(
    (total, game) => total + (props.roomCounts[game.key] ?? 0),
    0,
  )
}

function showCategory(category: GameCategory) {
  activeCategoryId.value = category.id
}

function showOverview() {
  activeCategoryId.value = null
}
</script>

<template>
  <section class="game-category-browser" aria-live="polite">
    <div v-if="!activeCategory" key="overview" class="category-overview-view">
      <header class="hall-section-header">
        <h2>游戏分类</h2>
        <button type="button" @click="emit('browse')">
          全部 {{ games.length }} 款<ChevronRight :size="16" />
        </button>
      </header>

      <div class="category-card-grid" aria-label="选择游戏分类">
        <GameCategoryCard
          v-for="category in categories"
          :key="category.id"
          :category="category"
          :room-count="categoryRoomCount(category)"
          @select="showCategory(category)"
        />
      </div>
    </div>

    <div v-else key="detail" class="category-detail-view">
      <header class="category-detail-header">
        <BackNavigationButton label="返回游戏分类" @click="showOverview" />
        <span>
          <strong>{{ activeCategory.name }}</strong>
          <em>{{ activeCategory.description }}</em>
        </span>
        <aside>
          <b>{{ activeCategory.games.length }} 款游戏</b>
          <em v-if="categoryRoomCount(activeCategory)">
            {{ categoryRoomCount(activeCategory) }} 个实时房间
          </em>
          <em v-else>选择一款开始</em>
        </aside>
      </header>

      <div v-if="activeCategory.games.length" class="category-game-grid" :aria-label="`${activeCategory.name}游戏`">
        <GameLibraryCard
          v-for="game in activeCategory.games"
          :key="game.key"
          :game="game"
          :room-count="roomCounts[game.key]"
          @select="emit('select', game)"
        />
      </div>

      <div v-else class="category-empty-state" role="status">
        <PackageOpen :size="31" />
        <strong>社区作品正在准备中</strong>
        <span>新的社区游戏通过校验后，会自动出现在这里。</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.category-detail-header em { color: var(--muted); font-size: 13px; font-style: normal; }

.category-card-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
}

.category-detail-header {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 15px;
  min-height: 108px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
  padding-block: 16px;
}

@media (max-width: 1040px) {
  .category-card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

.category-detail-header > span {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.category-detail-header strong {
  font-size: clamp(24px, 3vw, 35px);
  font-weight: 680;
  letter-spacing: -.035em;
}

.category-detail-header aside {
  display: grid;
  gap: 4px;
  border-left: 1px solid var(--line);
  padding-left: 18px;
  text-align: right;
}

.category-detail-header aside b {
  color: var(--text-soft);
  font-size: 12px;
}

.category-detail-header aside em {
  font-size: 12px;
}

.category-game-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.category-empty-state {
  min-height: 250px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 8px;
  border: 1px dashed color-mix(in srgb, var(--accent) 32%, var(--line));
  border-radius: var(--radius-card);
  color: var(--muted);
  background: color-mix(in srgb, var(--accent) 3%, var(--surface-inset));
  text-align: center;
}

.category-empty-state > svg { color: var(--accent); }
.category-empty-state > strong { color: var(--text); font-size: 15px; }
.category-empty-state > span { font-size: 10px; }

@media (max-width: 1100px) {
  .category-game-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 679px) {
  .category-card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .category-game-grid { grid-template-columns: 1fr; }
  .category-detail-header {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 11px;
    min-height: 72px;
    padding: 8px 0 16px;
  }
  .category-detail-header strong { font-size: 25px; }
  .category-detail-header > span > em,
  .category-detail-header aside { display: none; }
}
</style>
