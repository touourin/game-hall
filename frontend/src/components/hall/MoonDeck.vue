<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight, Rocket, Swords } from '@lucide/vue'
import { gameCover } from '../../gameCover'
import { featuredArtwork } from '../../roomArtwork'
import { featuredGames, visibleEditions, type FeaturedGameEvents } from './featuredGames'

const props = defineProps<{ index: number }>()
defineEmits<FeaturedGameEvents>()
const featured = computed(() => featuredGames[props.index])
const covers = computed(() => featuredGames.map((edition) => featuredArtwork(edition.game.key)))
const hand = computed(() => visibleEditions(props.index))
</script>

<template>
  <div class="moon-stage">
    <div class="scene" aria-hidden="true">
      <img :key="featured.key" :class="{ deepwild: featured.key === 'deepwild' }" v-bind="covers[index]" fetchpriority="high" alt="" />
    </div>
    <div class="stars" aria-hidden="true">
      <i
        v-for="n in 24"
        :key="n"
        :style="{
          left: ((n * 37) % 98) + '%',
          top: ((n * 71) % 85) + 15 + '%',
          animationDelay: -n * 0.91 + 's',
          animationDuration: (n % 4) + 5 + 's',
        }"
      />
    </div>
    <div class="hero hall-hub-copy">
      <div aria-live="polite" aria-atomic="true" class="copy">
        <div class="over">{{ featured.title }}</div>
        <h1 class="heading" :class="{ long: featured.game.name.length > 4 }">{{ featured.game.name }}</h1>
        <div class="describe">{{ featured.category }}<i />{{ featured.game.players }}</div>
      </div>
      <div class="actions">
        <button type="button" class="start solid" @click="$emit('start')">
          <component :is="featured.chooseMode ? Rocket : Swords" :size="17" />{{ featured.startLabel }}
        </button>
        <button type="button" class="ghost" @click="$emit('join')">凭码加入</button>
      </div>
    </div>
    <span class="picknote">选择游戏</span>
    <div class="deck" role="group" aria-label="选择游戏">
      <button type="button" class="arrow prior" aria-label="上一个游戏" @click="$emit('step', -1)">
        <ChevronLeft />
      </button>
      <button
        v-for="{ edition, slot, offset, distance, label } in hand"
        :key="edition.key"
        type="button"
        class="tarot"
        :class="{ active: !distance, edge: distance === 2 }"
        :aria-pressed="index === slot"
        :aria-label="label"
        :style="{
          '--offset': offset,
          '--deg': offset * 7 + 'deg',
          '--ty': (distance ? distance * 5 - 9 : -12) + 'px',
          zIndex: 5 - distance,
        }"
        @click="$emit('pick', slot)"
      >
        <img v-if="edition.key === 'deepwild'" class="capsule" alt="" :src="gameCover(edition.key)" draggable="false" />
        <img v-else alt="" v-bind="covers[slot]" draggable="false" />
        <span aria-hidden="true" class="edges">✦<span>✦</span></span>
        <b>{{ edition.game.name }}</b>
        <i class="jewel" />
      </button>
      <button type="button" class="arrow later" aria-label="下一个游戏" @click="$emit('step', 1)">
        <ChevronRight />
      </button>
    </div>
  </div>
</template>

<style scoped>
.moon-stage {
  position: relative;
  isolation: isolate;
  height: clamp(610px, 59cqw, 740px);
  padding-top: var(--nav-height);
  color: #fff7e3;
  font: 650 15px var(--display-font);
}
@keyframes reveal {
  from {
    opacity: 0.45;
  }
  to {
    opacity: 1;
  }
}
@keyframes float {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  45% {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: translate(12px, -45px);
  }
}
@keyframes gleam {
  0%,
  68% {
    left: -70%;
  }
  100% {
    left: 124%;
  }
}
.moon-stage .actions {
  display: flex;
  gap: 14px;
  align-items: center;
}
.moon-stage .actions button {
  height: 48px;
  padding-inline: 23px;
  font-size: 15px;
  font-weight: 700;
  border: 1px solid;
}
.moon-stage .actions .solid {
  color: var(--primary-text);
  border: none;
}
.moon-stage .tarot:focus-visible {
  outline-offset: -5px;
}
.moon-stage .scene {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  background: var(--surface);
}
.moon-stage .scene img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 84%;
  object-fit: cover;
  object-position: 67% 45%;
  animation: reveal 0.6s ease-out;
}
.moon-stage .scene:after {
  position: absolute;
  content: '';
  inset: 0;
  background:
    linear-gradient(180deg, #040915a8, transparent 19%, transparent 52%, #060c1c 85%),
    linear-gradient(90deg, #03091894 1%, #060c1c33 45%, transparent 70%);
}
.moon-stage .stars {
  position: absolute;
  inset: 0 0 22%;
  pointer-events: none;
  overflow: hidden;
  z-index: 0;
}
.moon-stage .stars i {
  position: absolute;
  background: #fff3c3;
  width: 2px;
  height: 2px;
  border-radius: 50%;
  box-shadow: 0 0 5px 1px #efa231;
  animation: float 6s ease-in infinite;
}
.moon-stage .hero {
  height: calc(100% - var(--deck-area));
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  padding-left: 8%;
  padding-bottom: 7px;
  isolation: isolate;
}
.moon-stage .over {
  color: var(--accent);
  font:
    500 13px Georgia,
    serif;
  letter-spacing: 0.38em;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: 4px;
}
.moon-stage .over:after {
  content: '';
  width: 68px;
  height: 1px;
  background: linear-gradient(90deg, var(--accent), transparent);
}
.moon-stage .heading {
  font: 800 clamp(62px, 8cqw, 87px)/1.2 var(--display-font);
  letter-spacing: 0.09em;
  text-shadow: 0 3px 22px #021127;
  margin: 9px 0 14px;
  color: #fff8dc;
}
.moon-stage .describe {
  font-size: 15px;
  letter-spacing: 0.12em;
  display: flex;
  gap: 15px;
  align-items: center;
  text-shadow: 0 1px 7px #000;
}
.moon-stage .describe:before {
  content: '';
  display: block;
  width: 27px;
  height: 1px;
  background: var(--accent);
}
.moon-stage .describe i {
  width: 5px;
  height: 5px;
  background: var(--accent);
  transform: rotate(45deg);
}
.moon-stage .hero .actions {
  margin-top: 32px;
}
.moon-stage .actions button {
  letter-spacing: 0.12em;
  gap: 10px;
}
.moon-stage .solid {
  font-weight: 900;
  position: relative;
  clip-path: polygon(
    0 8px,
    8px 0,
    calc(100% - 8px) 0,
    100% 8px,
    100% calc(100% - 8px),
    calc(100% - 8px) 100%,
    8px 100%,
    0 calc(100% - 8px)
  );
  background: linear-gradient(105deg, #cba066, var(--accent) 17%, #ffedbd 53%, var(--accent) 83%, #c69754);
  overflow: hidden;
}
.moon-stage .hero .solid {
  padding-inline: 34px;
}
.moon-stage .solid:before {
  content: '';
  position: absolute;
  inset: 4px;
  border: 1px solid #82511e82;
  pointer-events: none;
}
.moon-stage .solid:after {
  content: '';
  position: absolute;
  top: -20%;
  width: 42%;
  height: 145%;
  background: linear-gradient(90deg, transparent, #ffffff59, transparent);
  transform: skewX(-24deg);
  animation: gleam 6s infinite;
  pointer-events: none;
}
.moon-stage .ghost {
  color: var(--text);
  background: #060f20ad;
  border-color: #d9bd8988;
}
.moon-stage .deck {
  position: absolute;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  inset: auto 0 4px;
  gap: 0;
  isolation: isolate;
}
.moon-stage .tarot {
  bottom: 0;
  height: var(--h);
  width: calc(var(--h) * 0.728);
  border: 1px solid #f2d092;
  overflow: hidden;
  border-radius: 9px;
  background: var(--surface);
  isolation: isolate;
  transform: translateY(var(--ty)) rotate(var(--deg));
  transform-origin: bottom center;
  transition:
    transform 0.4s,
    left 0.38s,
    border-color 0.4s;
  box-shadow: 0 9px 19px #02050bd6;
  display: flex;
  align-items: flex-end;
  position: absolute;
  left: calc(50% - var(--h) * 0.364 + var(--offset) * var(--stride));
}
.moon-stage .tarot img {
  position: absolute;
  height: 100%;
  width: 100%;
  object-fit: cover;
  object-position: 76% center;
  top: 0;
  left: 0;
  z-index: -2;
}
.moon-stage .tarot .capsule {
  object-position: center;
}
.moon-stage .tarot:before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, #030810 2%, #040715e3 19%, transparent 58%), #040b1a32;
  z-index: -1;
}
.moon-stage .tarot:after {
  position: absolute;
  inset: 4px;
  border-radius: 5px;
  border: 1px solid #f2d09288;
  pointer-events: none;
  content: '';
}
.moon-stage .tarot b {
  display: block;
  font-size: 15px;
  letter-spacing: 0.09em;
  padding-bottom: 24px;
  color: #fff5d5;
  text-shadow: 0 2px 5px #000;
}
.moon-stage .tarot .edges {
  position: absolute;
  left: 8px;
  right: 8px;
  top: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 16px;
  color: var(--accent);
  filter: drop-shadow(0 0 3px #291700);
}
.moon-stage .tarot.active {
  border-color: #fff5c1;
  box-shadow:
    0 0 0 2px #b28b4f,
    0 0 24px #ffaf3761,
    0 7px 12px #000c;
}
.moon-stage .tarot.active:before {
  background: linear-gradient(0deg, #040913 0%, #040913d4 18%, transparent 43%);
}
.moon-stage .tarot.active b {
  color: #ffdf9a;
}
.moon-stage .tarot.active .jewel {
  position: absolute;
  bottom: 9px;
  width: 7px;
  height: 7px;
  background: var(--accent);
  transform: rotate(45deg);
}
.moon-stage .deck .arrow {
  top: auto;
  bottom: 53px;
  color: var(--accent);
  height: 46px;
  width: 46px;
  position: absolute;
  border-radius: 50%;
  border: 1px solid var(--line);
  z-index: 8;
}
.moon-stage .deck .prior {
  left: 8%;
}
.moon-stage .deck .later {
  right: 8%;
}
.moon-stage .picknote {
  white-space: nowrap;
  width: max-content;
  position: absolute;
  left: 50%;
  bottom: calc(var(--h) + 37px);
  transform: translateX(-50%);
  color: var(--accent);
  display: flex;
  align-items: center;
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.2em;
  gap: 15px;
  text-shadow: 0 1px 3px #000;
}
.moon-stage .picknote:before,
.moon-stage .picknote:after {
  content: '';
  width: 86px;
  height: 1px;
  background: linear-gradient(90deg, transparent, #d0a461);
}
.moon-stage .picknote:after {
  transform: rotate(180deg);
}

.moon-stage {
  --h: clamp(145px, 17.5cqw, 207px);
  --stride: calc(var(--h) * 0.61);
  --deck-area: calc(var(--h) + 32px);
}
.moon-stage .heading.long {
  font-size: clamp(34px, 6.25cqw, 65px);
}
.moon-stage .heading {
  text-wrap: nowrap;
}
@media (hover: hover) {
  .moon-stage .tarot:hover {
    transform: translateY(calc(var(--ty) - 14px)) rotate(var(--deg));
  }
  .moon-stage button:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .moon-stage .solid:hover {
    color: var(--primary-text);
    filter: brightness(1.08);
  }
}
@container spotlight (width < 825px) {
  .moon-stage .deck .prior {
    left: 4%;
  }
  .moon-stage .deck .later {
    right: 4%;
  }

  .moon-stage .hero {
    padding-left: 6%;
  }
  .moon-stage .scene img {
    object-position: 64% 50%;
  }
}
@container spotlight (width < 665px) {
  .moon-stage {
    height: 642px;
    --h: clamp(114px, 31cqw, 130px);
    --stride: calc(var(--h) * 0.526);
  }
  .moon-stage .copy {
    display: flex;
    align-items: center;
    flex-direction: column;
  }
  .moon-stage .heading.long {
    font-size: clamp(32px, 9cqw, 48px);
  }
  .moon-stage .actions button {
    height: 46px;
    font-size: 14px;
  }
  .moon-stage .scene img {
    height: 63%;
    object-position: 79% 45%;
  }
  .moon-stage .scene img.deepwild {
    height: 50%;
    object-position: 84% center;
    mask-image: linear-gradient(#000 62%, transparent 100%);
  }
  .moon-stage .scene:after {
    background:
      linear-gradient(180deg, #050b1bab 0%, transparent 13%, transparent 28%, #060c1c 61%),
      linear-gradient(90deg, #060c1c70, transparent);
  }
  .moon-stage .hero {
    height: 390px;
    align-items: center;
    justify-content: flex-end;
    padding: 0 0 20px;
  }
  .moon-stage .heading {
    font-size: 54px;
    letter-spacing: 0.14em;
    text-indent: 0.14em;
    margin: 6px 0;
  }
  .moon-stage .over {
    font-size: 11px;
    margin-left: 0;
    text-shadow: 0 1px 4px #000;
  }
  .moon-stage .over:before,
  .moon-stage .over:after {
    content: '';
    display: block;
    width: 36px;
    height: 1px;
    background: var(--accent);
  }
  .moon-stage .describe {
    font-size: 14px;
    gap: 10px;
  }
  .moon-stage .describe:before {
    display: none;
  }
  .moon-stage .hero .actions {
    margin-top: 22px;
    gap: 12px;
  }
  .moon-stage .hero .solid {
    padding-inline: 18px;
  }
  .moon-stage .hero .ghost {
    padding-inline: 14px;
  }
  .moon-stage .tarot b {
    font-size: 12px;
    letter-spacing: 0;
    padding-bottom: 21px;
  }
  .moon-stage .tarot .edges {
    left: 6px;
    right: 6px;
    top: 6px;
  }
  .moon-stage .deck {
    bottom: 4px;
  }
  .moon-stage .picknote {
    bottom: 155px;
    font-size: 12px;
  }
  .moon-stage .picknote:before,
  .moon-stage .picknote:after {
    width: 38px;
  }
  .moon-stage .deck .arrow {
    bottom: 139px;
    height: 44px;
    width: 44px;
    border: 0;
  }
  .moon-stage .deck .prior {
    left: 9px;
  }
  .moon-stage .deck .later {
    right: 9px;
  }
  .moon-stage .deck .tarot:not(.active) b {
    font-size: 11px;
  }
}

@container spotlight (width < 372px) {
  .moon-stage .tarot.edge {
    display: none;
  }
  .moon-stage {
    --h: 125px;
    --stride: 88px;
  }
}
</style>
