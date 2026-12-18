<script setup lang="ts">
import { computed } from 'vue'
import { UsersRound } from '@lucide/vue'
import type { GameCatalogItem } from '../types/arcade'
import { roomArtwork } from '../roomArtwork'
import { appearance } from '../theme'
import PixelTitle from './hall/PixelTitle.vue'

const props = defineProps<{
  game: GameCatalogItem
  description: string
}>()

const artwork = computed(() => roomArtwork(props.game.key))
const longTitle = computed(() => props.game.name.length > 6)
</script>

<template>
  <div class="match-hero" :class="appearance.id">
    <img :key="artwork.src" v-bind="artwork" class="match-banner" alt="" fetchpriority="high" />
    <div class="match-hero-copy">
      <div class="match-meta">
        <span><slot name="category" /></span>
        <UsersRound :size="16" aria-hidden="true" /> {{ game.players }}
      </div>
      <h1 :class="{ 'long-title': longTitle }">
        <PixelTitle v-if="appearance.id === 'console'" :name="game.name" />
        <template v-else>{{ game.name }}</template>
      </h1>
      <p>{{ description }}</p>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.match-hero {
  position: relative;
  display: flex;
  isolation: isolate;
  overflow: hidden;
  align-items: center;
  min-height: clamp(392px, 43cqw, 522px);
  border-radius: var(--radius-panel);
  background: #111d30;
  color: #fff;
  box-shadow: 0 12px 44px #0001;
}
.match-banner, .match-hero::after {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
}
.match-banner { object-fit: cover; object-position: 73% 38%; }
.match-hero::after {
  content: '';
  background: linear-gradient(90deg, #020813bb, #04081276 35%, transparent 70%),
              linear-gradient(18deg, #02050f88, transparent 68%);
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #ffffff16;
}
.match-hero-copy {
  position: relative;
  min-width: 0;
  padding: 42px 5.4%;
  width: min(63%, 670px);
  text-shadow: 0 2px 12px #0006;
}
.match-meta { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 550; color: #fffffff2; }
.match-meta > span { margin-right: 8px; padding-right: 16px; border-right: 1px solid #ffffff63; }
h1 {
  font-size: clamp(50px, 6.5cqw, 82px); line-height: 1.1; letter-spacing: -.045em;
  text-wrap: balance; margin: 18px 0 14px -.04em; color: white; overflow-wrap: anywhere;
}
p { color: #ffffffeb; margin: 0; font-size: 18px; line-height: 1.6; max-width: 27em; text-wrap: balance; }
.lunar h1 { font-family: var(--display-font); font-weight: 800; letter-spacing: var(--title-spacing); }
.lunar::after { box-shadow: inset 0 0 0 1px #ddc39255; }
.console {
  border: 11px solid #25263d;
  border-bottom-width: 22px;
  box-shadow: inset 0 0 0 2px #10111e, 0 3px #a4a7b9;
}
.console .match-banner { image-rendering: pixelated; }
.console::before {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: 0;
  background: repeating-linear-gradient(#17153421 0 1px, transparent 1px 3px);
}
.console h1 { font-size: clamp(35px, 6cqw, 68px); }

.match-hero .long-title { font-size: clamp(34px, 4.9cqw, 62px); }
@media (prefers-reduced-motion: no-preference) {
  .match-banner { animation: arrive 1s ease-out; }
  @keyframes arrive { from { opacity: .5; transform: scale(1.035); } }
}
@container (max-width: 720px) {
  .match-hero {
    --scene-height: clamp(238px, 79cqw, 375px);
    background: #070e20;
    min-height: 0;
  }
  .match-banner {
    height: var(--scene-height);
    object-position: 88% center;
    mask-image: linear-gradient(black 46%, #0006 78%, transparent);
  }
  .match-hero::after { background: none; }
  .match-hero-copy { width: 100%; padding: calc(var(--scene-height) * .78) 5.5% 22px; }
  h1 { font-size: clamp(40px, 11.5cqw, 55px); margin: 10px 0 8px; }
  .match-hero .long-title { font-size: clamp(26px, 8cqw, 44px); }
  p { font-size: 15px; max-width: none; }
  .match-meta { font-size: 13px; text-shadow: 0 1px 6px #000, 0 1px 3px #000; }
}
@container (max-width: 430px) {
  .console { border-width: 6px; border-bottom-width: 14px; }
  .console .match-hero-copy { padding-inline: 4%; }
}
</style>
