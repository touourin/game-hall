<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, Pause, Play } from '@lucide/vue'
import { gameCatalogItem } from '../../gameCatalog'
import type { GameCatalogItem } from '../../types/arcade'
import { currentScheme } from '../../theme'
import dawn from '../../assets/game-hall/avalon-dawn.webp'
import lake from '../../assets/game-hall/avalon-lake.webp'
import HallScene from './HallScene.vue'

defineProps<{ playing: boolean }>()
defineEmits<{ select: [game: GameCatalogItem]; toggle: [] }>()

const pixel = ref(false)
const tabletop = gameCatalogItem('avalon')!
const arena = gameCatalogItem('pixel_push')!
const featured = computed(() => pixel.value ? arena : tabletop)
const nextGame = computed(() => pixel.value ? tabletop : arena)
let touchStart: { x: number; y: number } | null = null

function onTouchStart(event: TouchEvent) {
  const finger = event.touches[0]
  touchStart = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null
}

function onTouchEnd(event: TouchEvent) {
  if (!touchStart) return
  const dx = event.changedTouches[0].clientX - touchStart.x
  const dy = event.changedTouches[0].clientY - touchStart.y
  touchStart = null
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.5) pixel.value = dx < 0
}
</script>

<template>
  <section
    class="hall-hub" :class="{ arena: pixel, daylight: !pixel && currentScheme === 'light' }" aria-label="推荐游戏"
    @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd"
  >
    <div :key="featured.key" class="scene" :class="{ playing }">
      <img v-if="!pixel" :src="currentScheme === 'light' ? dawn : lake" fetchpriority="high" alt="" />
      <HallScene :pixel="pixel" :playing="playing" />
    </div>
    <div class="hall-hub-copy">
      <div aria-live="polite">
        <span>{{ pixel ? '多人派对' : '推理社交' }} · {{ featured.players }}</span>
        <h1>{{ featured.name }}</h1>
        <p>{{ pixel ? '把对手撞出擂台！' : '谁在守护圣杯，谁在伪装忠诚？' }}</p>
      </div>
      <button type="button" class="start" @click="$emit('select', featured)">
        <Play :size="16" fill="currentColor" />进入游戏
      </button>
    </div>
    <div class="controls">
      <button type="button" :aria-label="playing ? '暂停动效' : '播放动效'" @click="$emit('toggle')">
        <Pause v-if="playing" :size="16" fill="currentColor" /><Play v-else :size="16" fill="currentColor" />
      </button>
      <button
        type="button" class="swap" :aria-label="`切换推荐到${nextGame.name}`"
        :title="`切换推荐到${nextGame.name}`" @click="pixel = !pixel"
      >
        <ChevronLeft v-if="pixel" :size="19" />
        <i :class="{ active: !pixel }"></i><i :class="{ active: pixel }"></i>
        <ChevronRight v-if="!pixel" :size="19" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.hall-hub {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  height: clamp(306px, 27.5vw, 390px);
  overflow: hidden;
  border-radius: 26px;
  background: #151a20;
  color: white;
}
.scene, img, .hall-hub::before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
@media (prefers-reduced-motion: no-preference) {
  .scene.playing { animation: reveal .28s ease-out; }
}
@keyframes reveal {
  from { opacity: .56; }
  to { opacity: 1; }
}
img { object-fit: cover; object-position: 70% 26%; }
.hall-hub::before {
  content: '';
  z-index: 1;
  background: linear-gradient(90deg, #02040673, transparent 62%), linear-gradient(transparent 66%, #02040747);
  pointer-events: none;
}
.hall-hub-copy { position: relative; z-index: 1; padding-left: clamp(32px, 5vw, 76px); }
span { color: #fffd; font-weight: 500; font-size: 15px; }
h1 {
  font-size: clamp(48px, 5.3vw, 76px);
  font-weight: 700;
  letter-spacing: -.035em;
  line-height: 1.15;
  margin: 10px 0 12px -.04em;
}
p { font-size: clamp(15px, 1.3vw, 18px); color: #fffe; line-height: 1.5; margin: 0; }
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  height: 44px;
  min-width: 44px;
  padding: 0;
  gap: 8px;
  border: none;
  border-radius: 100px;
}
.start {
  margin-top: clamp(24px, 2.2vw, 34px);
  background: #fff;
  color: #111;
  font-size: 15px;
  font-weight: 600;
  height: 46px;
  padding-inline: 25px 28px;
}
.start:hover { background: #e3e3e6; }
.controls {
  position: absolute;
  z-index: 1;
  bottom: 22px;
  right: 24px;
  display: flex;
  gap: 10px;
}
.controls button {
  background: #ffffff24;
  box-shadow: inset 0 0 0 1px #fff1;
  backdrop-filter: blur(18px);
}
.controls button:hover { background: #fff3; }
.swap { padding: 0 14px; gap: 6px; }
.swap i { height: 6px; width: 6px; border-radius: 6px; background: #fff6; }
.swap i.active { background: white; }
.arena h1 { font-size: clamp(35px, 4.6vw, 62px); }
.arena::before { background: linear-gradient(90deg, #0c071976, transparent 62%); }
.daylight { background: #e5ebf1; }
.daylight::before { background: linear-gradient(90deg, #f4f6fa40, transparent 56%); }
.daylight .hall-hub-copy { color: var(--text); }
.daylight span, .daylight p { color: var(--text-soft); }
.daylight .start { color: var(--primary-text); background: var(--primary-start); }
.daylight .start:hover { background: var(--primary-end); }
.daylight .controls button { background: #0c11188f; }
.daylight .controls button:hover { background: #0c1118b0; }
@media (max-width: 679px) {
  .hall-hub { height: clamp(244px, 61vw, 296px); border-radius: 20px; }
  .hall-hub-copy { padding-left: clamp(18px, 5.6vw, 30px); }
  img { object-position: 68% 30%; }
  .hall-hub::before {
    background: linear-gradient(90deg, #02040899, #02040866 36%, transparent 63%), linear-gradient(transparent 40%, #02040770);
  }
  .daylight::before { background: linear-gradient(90deg, #f8fafcb8, #f6f9fc99 36%, transparent 63%); }
  span { font-size: 12px; }
  h1 { font-size: clamp(36px, 10vw, 48px); margin-block: 7px 8px; }
  .arena h1 { font-size: clamp(23px, 7.3vw, 36px); }
  p { font-size: 13px; max-width: 7.1em; }
  .arena p { max-width: none; }
  .start { margin-top: 20px; height: 44px; font-size: 14px; padding-inline: 16px 19px; }
  .controls { bottom: 12px; right: 12px; gap: 6px; }
  .swap { padding: 0 10px; }
}
</style>
