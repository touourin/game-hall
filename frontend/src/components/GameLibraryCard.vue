<script setup lang="ts">
import { Play, UsersRound } from '@lucide/vue'
import type { GameCatalogEntry } from '../gameCatalog'
import { appearance } from '../theme'
import GameCardArtwork from './GameCardArtwork.vue'

defineProps<{
  game: GameCatalogEntry
  roomCount?: number
  quick?: boolean
}>()

defineEmits<{ select: [] }>()
</script>

<template>
  <button
    type="button" class="game-entry"
    :class="[appearance.id, quick ? 'game-shortcut' : 'game-library-card']"
    :aria-label="`打开${game.name}`"
    :aria-description="[game.players, roomCount && `${roomCount} 个房间`, game.description].filter(Boolean).join('，')"
    @click="$emit('select')"
  >
    <GameCardArtwork :game-key="game.key" />
    <span v-if="!quick && appearance.id === 'lunar'" class="corners" aria-hidden="true">✦<span>✦</span></span>
    <span class="game-library-copy">
      <strong>{{ game.name }}</strong>
      <Play v-if="appearance.id === 'console'" class="play" aria-hidden="true" fill="currentColor" />
      <span class="game-library-meta">
        <UsersRound aria-hidden="true" :size="14" />{{ game.players }}
        <span v-if="roomCount" class="live">{{ roomCount }} 个房间</span>
      </span>
      <small v-if="!quick">{{ game.description }}</small>
    </span>
  </button>
</template>

<style scoped>
.game-entry {
  position: relative;
  isolation: isolate;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  min-width: 0;
  gap: 0;
  padding: 0;
  color: var(--text);
  cursor: pointer;
  text-align: center;
}

.game-entry .game-card-art { flex: none; border-radius: 0; }
.game-library-copy { position: relative; display: grid; justify-items: center; gap: 8px; min-width: 0; }
strong {
  font: 800 clamp(17px, 10cqi, 26px)/1.3 var(--display-font);
  letter-spacing: var(--title-spacing);
  overflow-wrap: anywhere;
  text-wrap: balance;
  line-break: strict;
}
.game-library-meta, .live { display: flex; align-items: center; gap: 5px; }
.game-library-meta {
  flex-wrap: wrap;
  justify-content: center;
  font-size: 13px;
  line-height: 1.4;
  word-break: keep-all;
  text-wrap: balance;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.live::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-left: 5px;
  background: var(--green);
}
small {
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
  overflow-wrap: anywhere;
  text-wrap: pretty;
}

/* 月蚀牌局 · Full-bleed print, continuous foil frame and a small inlaid diamond. */
.lunar {
  --foil: #ecc585;
  overflow: hidden;
  border: 1px solid #bb955d;
  border-radius: 11px;
  background: linear-gradient(160deg, #1b2a45, #0b162c 68%, #0a1123);
  box-shadow: 0 8px 18px #0003;
}
.lunar::after {
  content: '';
  position: absolute;
  inset: 5px;
  border: 1px solid #f6d39868;
  border-radius: 6px;
  pointer-events: none;
}
.lunar .game-card-art { mask-image: linear-gradient(black 55%, #000c 70%, transparent); }
.lunar .game-library-copy {
  margin-top: -13%;
  padding: 0 13px 24px;
  color: #fff5dc;
  text-shadow: 0 2px 6px #030915;
}
.lunar .game-library-meta { color: var(--foil); }
.corners {
  position: absolute;
  inset: 9px 11px auto;
  display: flex;
  justify-content: space-between;
  color: #ffe1a7;
  font-size: 17px;
  line-height: 1;
  text-shadow: 0 1px 6px #321b08;
}
.lunar.game-library-card .game-library-copy::before {
  content: '◆';
  width: 66%;
  font: 11px/1 serif;
  color: var(--foil);
  background: linear-gradient(90deg, transparent, var(--foil) 38%, transparent 39% 61%, var(--foil) 62%, transparent) center / 100% 1px no-repeat;
}

/* 像素掌机 · A recessed label, moulded vents and a violet play key. */
.console {
  --rail: repeating-linear-gradient(#9598ad 0 2px, #fff 2px 4px);
  padding: 23px 10px 10px;
  border: 1px solid #aaadbf;
  border-radius: 15px 15px 26px 15px;
  background: linear-gradient(125deg, #fff, #e7e8f2 64%, #d1d3e1);
  box-shadow: inset 0 2px #fff, inset 0 -2px #eff0f8, 0 4px #9da0b6, 0 8px 11px #26224618;
  text-align: left;
}
.console::before {
  content: '';
  position: absolute;
  top: 7px;
  left: 12px;
  right: 12px;
  height: 10px;
  background:
    var(--rail) left / 24% 100% no-repeat,
    var(--rail) right / 24% 100% no-repeat,
    linear-gradient(90deg, #ff5545 33.33%, #ffb224 33.33% 66.66%, #4d52cb 66.66%) center / 32px 6px no-repeat;
}
.console .game-card-art {
  aspect-ratio: 1.15;
  border: 3px solid #2a2946;
  border-radius: 7px;
  box-shadow: 0 1px #fff, 0 -2px #a1a4bd;
}
.console .game-library-copy {
  grid-template-columns: minmax(0, 1fr) auto;
  flex: 1;
  align-content: start;
  justify-items: start;
  padding: 14px 6px 8px;
  gap: 7px;
}
.console strong { font-size: clamp(16px, 9.5cqi, 22px); }
.console.game-library-card .game-library-meta, .console small { grid-column: 1 / -1; }
.console .game-library-meta { justify-content: flex-start; color: var(--accent-deep); font-weight: 650; }
.play {
  width: 26px;
  height: 23px;
  padding: 5px 5px 5px 7px;
  border-radius: 50%;
  background: linear-gradient(#6565dc, #3936aa);
  color: #fff;
  box-shadow: 0 3px #262163, 0 -1px #bfc1da, 0 4px 4px #15162544;
}
.console .play { grid-area: 1 / 2; align-self: center; justify-self: end; }
.console.game-shortcut .play { grid-row: 1 / 3; }

/* Shelf versions stay horizontal, including the two-column mobile layout. */
.game-shortcut {
  flex-direction: row;
  align-items: center;
  text-align: left;
}
.game-shortcut .game-library-copy {
  margin: 0;
  padding: 0;
  justify-items: start;
  gap: 6px;
}
.game-shortcut strong { padding: 0; font-size: clamp(15px, 8cqi, 21px); }
.game-shortcut .game-library-meta { justify-content: flex-start; }
.game-shortcut.lunar { min-height: clamp(94px, 9vw, 124px); }
.game-shortcut.lunar .game-card-art {
  position: absolute;
  inset: 0 0 0 auto;
  width: 64%;
  height: 100%;
  mask-image: linear-gradient(90deg, transparent, #0004 22%, black 60%);
}
.game-shortcut.lunar .game-library-copy { width: 60%; padding: 18px 0 18px 8%; }
.game-shortcut.console { padding: 9px 12px 9px 9px; gap: 12px; border-radius: 10px 10px 23px 10px; }
.game-shortcut.console .game-card-art { width: 35%; aspect-ratio: 1; }
.game-shortcut.console::before { display: none; }

@container (max-width: 215px) {
  .game-library-meta { font-size: 12px; gap: 3px; }
  .game-library-meta svg { width: 12px; }
  .game-library-copy { gap: 5px; }
  small { font-size: 12px; }
  .console.game-shortcut .game-library-copy { grid-template-columns: minmax(0, 1fr); }
  .game-shortcut .play { display: none; }
  .game-shortcut .game-library-meta svg { display: none; }
}
@container (max-width: 180px) {
  .game-library-card .play { width: 21px; height: 18px; padding: 4px 4px 4px 6px; }
}
@media (max-width: 600px) {
  .game-shortcut.console { min-height: 72px; padding: 6px; gap: 8px; border-bottom-right-radius: 15px; }
  .game-shortcut.lunar { min-height: 84px; }
  .game-shortcut.lunar .game-library-copy { padding-block: 13px; }
  .game-library-card .game-library-copy { padding-inline: 10px; }
  .game-library-card.console { padding: 20px 6px 6px; }
  .game-library-card.console .game-library-copy { padding: 10px 4px 7px; }
  .console::before { top: 5px; }

  /* The unpaired final card fills the row in the two-column library. */
  .game-library-card:last-child:nth-child(odd) {
    flex-grow: 1;
    flex-direction: row;
    align-items: center;
    text-align: left;

    & .game-library-copy { justify-items: start; margin: 0; padding: 14px; }
    & .game-library-meta { justify-content: flex-start; }
    & strong { font-size: 19px; }
    &.lunar { flex-direction: row-reverse; }
    &.lunar .game-card-art {
      width: 44%;
      aspect-ratio: 1.2;
      mask-image: linear-gradient(90deg, transparent, black 30%);
    }
    &.lunar .game-library-copy { flex: 1; padding: 20px 0 20px 19px; }
    &.lunar .game-library-copy::before, & .corners, &.console::before { display: none; }
    &.console { padding: 7px; }
    &.console .game-card-art { width: 36%; aspect-ratio: 1; }
  }
}

@media (hover: hover) {
  .lunar:hover, .lunar:focus-visible {
    border-color: #ffe3a8;
    box-shadow: 0 6px 28px #c6883f35, inset 0 0 19px #d4a64e12;
  }
  .console:hover { border-color: #8584bd; }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .game-entry:hover { transform: translateY(-4px); }
  .lunar .game-card-art :deep(img) { transition: transform .5s ease-out; }
  .lunar:hover .game-card-art :deep(img) { transform: scale(1.04); }
}
@media (prefers-reduced-motion: no-preference) {
  .game-entry:active { transform: translateY(1px); }
  .console:active { box-shadow: inset 0 2px #fff, 0 1px #999cb0; }
}
</style>
