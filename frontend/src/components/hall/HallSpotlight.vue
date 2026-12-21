<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pause, Play } from '@lucide/vue'
import { appearance } from '../../theme'
import type { GameCatalogItem } from '../../types/arcade'
import { featuredGames } from './featuredGames'
import MoonDeck from './MoonDeck.vue'
import PocketConsole from './PocketConsole.vue'

defineProps<{ playing: boolean }>()
const emit = defineEmits<{
  select: [game: GameCatalogItem, action?: 'create' | 'join']
  toggle: []
  library: []
  rooms: []
}>()

const index = ref(0)
const featured = computed(() => featuredGames[index.value])
let touchStart: { x: number; y: number } | null = null

function step(direction: number) {
  index.value = (index.value + direction + featuredGames.length) % featuredGames.length
}

function start() {
  const { game, chooseMode } = featured.value
  if (chooseMode) emit('select', game)
  else emit('select', game, 'create')
}

function pick(next: number) {
  if (next === index.value) start()
  else index.value = next
}

function onTouchStart(event: TouchEvent) {
  const finger = event.touches[0]
  touchStart = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null
}

function onTouchEnd(event: TouchEvent) {
  if (!touchStart) return
  const dx = event.changedTouches[0].clientX - touchStart.x
  const dy = event.changedTouches[0].clientY - touchStart.y
  touchStart = null
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
}
</script>

<template>
  <section
    v-if="featuredGames.length"
    class="hall-hub" :class="[appearance.id, { playing }]" aria-label="推荐游戏"
    @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd" @touchcancel="touchStart = null"
    @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)"
  >
    <component
      :is="appearance.id === 'lunar' ? MoonDeck : PocketConsole"
      :index="index" @step="step" @pick="pick"
      @start="start" @join="emit('select', featured.game, 'join')"
      @library="emit('library')" @rooms="emit('rooms')"
    />
    <button type="button" class="motion" :aria-label="playing ? '暂停动效' : '播放动效'" @click="emit('toggle')">
      <Pause v-if="playing" :size="14" fill="currentColor" /><Play v-else :size="14" fill="currentColor" />
    </button>
  </section>
</template>

<style scoped>
.hall-hub {
  container: spotlight / inline-size;
  isolation: isolate;
  position: relative;
  overflow: hidden;
  touch-action: pan-y pinch-zoom;
}
:where(.hall-hub) :deep(button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  white-space: nowrap;
  touch-action: manipulation;
  position: relative;
}
.hall-hub:not(.playing) :deep(*), .hall-hub:not(.playing) :deep(*::after) {
  transition: none !important;
  animation: none !important;
}
.hall-hub .motion {
  position: absolute;
  z-index: 2;
  bottom: 6px;
  right: 8px;
  width: 44px;
  height: 44px;
  color: var(--muted);
}
.motion:hover { color: var(--accent); }
@container spotlight (width < 665px) {
  .lunar .motion { top: calc(var(--nav-height) + 6px); right: 5px; bottom: auto; color: #fff; filter: drop-shadow(0 1px 4px #000); }
  .console .motion { top: calc(var(--nav-height) + 14px); right: 23px; bottom: auto; color: white; background: #15172e77; border-radius: 50%; }
}
</style>
