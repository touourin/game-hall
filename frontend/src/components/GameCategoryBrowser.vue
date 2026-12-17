<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, Layers, PackageOpen } from '@lucide/vue'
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
        <div class="category-heading">
          <h1>{{ activeCategory.name }}</h1>
          <em>{{ activeCategory.description }}</em>
        </div>
        <aside>
          <b><Layers :size="16" aria-hidden="true" />{{ activeCategory.games.length }} 款游戏</b>
          <em v-if="categoryRoomCount(activeCategory)">
            {{ categoryRoomCount(activeCategory) }} 个实时房间
          </em>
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
  grid-template-columns: 1fr auto 1fr;
  justify-items: start;
  align-items: center;
  gap: 15px;
  min-height: 108px;
  margin-bottom: 18px;
  padding-block: 16px;
}

@media (max-width: 1040px) {
  .category-card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

.category-heading {
  display: grid;
  gap: 9px;
  text-align: center;
}

.category-detail-header h1 {
  margin: 0;
  font: 800 clamp(25px, 2.6vw, 36px)/1.3 var(--display-font);
  letter-spacing: var(--title-spacing);
}

:root[data-theme="lunar"] .category-detail-header h1 {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  letter-spacing: .08em;
}
:root[data-theme="lunar"] .category-detail-header h1::before,
:root[data-theme="lunar"] .category-detail-header h1::after {
  content: '';
  width: clamp(46px, 6vw, 92px);
  height: 8px;
  background: linear-gradient(90deg, transparent, var(--accent));
  clip-path: polygon(0 44%, 91% 44%, 95% 0, 100% 50%, 95% 100%, 91% 56%, 0 56%);
}
:root[data-theme="lunar"] .category-detail-header h1::after { transform: rotate(180deg); }
:root[data-theme="console"] .category-detail-header {
  grid-template-columns: auto minmax(0, 1fr) auto;
}
:root[data-theme="console"] .category-heading { text-align: left; }

.category-detail-header aside {
  justify-self: end;
  display: grid;
  gap: 4px;
  text-align: right;
  color: var(--text-soft);
}
.category-detail-header aside b {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  font-size: 14px;
}
.category-detail-header aside svg { color: var(--accent); }

.category-game-grid {
  --columns: 5;
  --gap: clamp(14px, 1.5vw, 22px);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--gap);
}
.category-game-grid > button {
  width: calc((100% + var(--gap)) / var(--columns) - var(--gap));
}
@media (max-width: 960px) {
  .category-game-grid { --columns: 3; }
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

@media (max-width: 600px) {
  .category-game-grid { --columns: 2; --gap: 12px; row-gap: 17px; }
}

@media (max-width: 679px) {
  .category-card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .category-detail-header {
    grid-template-columns: auto 1fr auto;
    gap: 12px;
    min-height: 68px;
    padding: 6px 0;
    margin-bottom: 10px;
  }
  .category-heading > em,
  .category-detail-header aside em,
  :root[data-theme="lunar"] .category-detail-header h1::before,
  :root[data-theme="lunar"] .category-detail-header h1::after { display: none; }
  .category-detail-header aside b { font-size: 12px; }
}
</style>
