<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { UsersRound } from '@lucide/vue'
import type { GameCatalogItem } from '../types/arcade'
import { appearance } from '../theme'
import PixelTitle from './hall/PixelTitle.vue'

defineProps<{
  game: GameCatalogItem
  artwork: { src?: string; style?: CSSProperties }
  description: string
  poster?: boolean
}>()
</script>

<template>
  <div class="match-hero" :class="[appearance.id, { poster }]">
    <img v-if="artwork.src" :key="artwork.src" v-bind="artwork" class="match-banner" alt="" fetchpriority="high" />
    <div class="match-hero-copy">
      <div class="match-meta">
        <span><slot name="category" /></span>
        <UsersRound :size="16" aria-hidden="true" /> {{ game.players }}
      </div>
      <h1>
        <PixelTitle v-if="appearance.id === 'console' && game.name.length <= 6" :name="game.name" />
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
.match-banner { object-fit: cover; object-position: 70% 33%; }
.match-hero::after {
  content: '';
  background: linear-gradient(90deg, #020813bb, #04081276 35%, transparent 70%),
              linear-gradient(18deg, #02050f88, transparent 68%);
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #ffffff16;
}
.match-hero-copy { min-width: 0; padding: 42px 5.4%; width: min(68%, 680px); text-shadow: 0 2px 12px #0004; }
.match-meta { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 550; color: #fffffff2; }
.match-meta > span { margin-right: 8px; padding-right: 16px; border-right: 1px solid #ffffff63; }
h1 {
  font-size: clamp(50px, 6.5cqw, 82px); line-height: 1.1; letter-spacing: -.045em;
  text-wrap: balance; margin: 18px 0 14px -.04em; color: white; overflow-wrap: anywhere;
}
p { color: #ffffffeb; margin: 0; font-size: 18px; line-height: 1.6; }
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
  background: repeating-linear-gradient(#17153433 0 1px, transparent 1px 3px);
}
.console h1 { font-size: clamp(35px, 6cqw, 68px); }

/* Anchor square covers on the right so the title never covers the subject. */
.poster { background: linear-gradient(125deg, #101f3b, #060e20 55%); }
.poster .match-banner {
  inset-inline-start: auto;
  width: 58%;
  object-position: center;
  mask-image: linear-gradient(90deg, transparent, black 40%);
}
.poster .match-hero-copy { width: 57%; padding-right: 0; }
.poster h1 { font-size: clamp(40px, 5.2cqw, 68px); }
.poster p { max-width: 26em; text-wrap: pretty; }
@media (prefers-reduced-motion: no-preference) {
  .match-banner { animation: arrive 1s ease-out; }
  @keyframes arrive { from { opacity: .5; transform: scale(1.035); } }
}
@container (max-width: 720px) {
  .match-hero { align-items: end; min-height: clamp(372px, 106cqw, 460px); }
  .match-banner { object-position: 77% 34%; }
  .match-hero::after { background: linear-gradient(0deg, #030712f5 0%, #050a168c 43%, transparent 78%), linear-gradient(62deg, #0507138a, transparent 73%); }
  .match-hero-copy { width: 100%; padding: 38px 6% 16px; }
  h1 { font-size: clamp(40px, 11.5cqw, 55px); margin: 10px 0 8px; }
  p { font-size: 15px; }
  .match-meta { font-size: 13px; }
  .poster .match-banner {
    width: 100%;
    height: clamp(260px, 83cqw, 380px);
    mask-image: linear-gradient(black 52%, transparent);
  }
  .poster .match-hero-copy { width: 100%; padding: clamp(174px, 55cqw, 275px) 6% 24px; }
  .poster h1 { font-size: clamp(30px, 9cqw, 46px); }
}
@container (max-width: 430px) {
  .console { border-width: 6px; border-bottom-width: 14px; }
  .console .match-hero-copy { padding-inline: 4%; }
}
</style>
