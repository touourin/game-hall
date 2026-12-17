<script setup lang="ts">
import { computed } from 'vue'
import { Play } from '@lucide/vue'
import { appearance } from '../../theme'
import { featuredGames, type FeaturedGameEvents } from './featuredGames'
import PixelTitle from './PixelTitle.vue'

const props = defineProps<{ index: number }>()
defineEmits<FeaturedGameEvents>()
const featured = computed(() => featuredGames[props.index])
</script>

<template>
  <div class="console-stage">
    <div class="machine">
      <div class="leftpad">
        <div class="cross">
          <button type="button" class="west" aria-label="上一个游戏" @click="$emit('step', -1)" />
          <button type="button" class="east" aria-label="下一个游戏" @click="$emit('step', 1)" />
          <button type="button" class="north" aria-label="游戏库" @click="$emit('library')" />
          <button type="button" class="south" aria-label="公开房间" @click="$emit('rooms')" />
          <i class="pivot" />
        </div>
        <span class="padCaption">切换游戏</span>
      </div>
      <div class="monitor">
        <div class="glass hall-hub-copy">
          <img
            :src="appearance.cover"
            alt=""
            :style="{ filter: 'hue-rotate(' + featured.hue + 'deg)' }"
            fetchpriority="high"
          />
          <span class="serial">{{ featured.title }}</span>
          <h1 aria-live="polite"><PixelTitle :name="featured.game.name" /></h1>
          <div class="desc">{{ featured.category }} / {{ featured.game.players }}</div>
          <button type="button" class="start startline" @click="$emit('create')">
            <Play :size="14" fill="currentColor" />创建房间
          </button>
        </div>
        <span class="chip">POWER</span><span class="stripe" />
      </div>
      <div class="rightpad">
        <div class="buttonsAB">
          <button type="button" aria-label="B 凭码加入" @click="$emit('join')">B</button>
          <button type="button" aria-label="A 创建房间" @click="$emit('create')">A</button>
        </div>
        <div class="vents"><i v-for="i in 6" :key="i" /></div>
      </div>
    </div>
    <div class="plastic-base">
      <div class="selectrow">
        <button type="button" @click="$emit('library')">游戏库</button>
        <button type="button" @click="$emit('join')">凭码加入</button>
      </div>
      <div class="carts" role="group" aria-label="选择游戏卡带">
        <button
          v-for="(edition, i) in featuredGames"
          :key="edition.key"
          type="button"
          class="cart"
          :class="{ selected: index === i, long: edition.game.name.length > 4 }"
          :aria-pressed="index === i"
          :aria-label="index === i ? '创建' + edition.game.name + '房间' : '切换推荐到' + edition.game.name"
          @click="$emit('pick', i)"
        >
          <span class="sticker" :style="{ backgroundColor: edition.color }">
            <img :src="edition.sticker" alt="" /><b>{{ edition.game.name }}</b>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.console-stage {
  padding: var(--nav-height) 0 34px;
  color: var(--text);
  background: linear-gradient(158deg, #f8f6ee 0%, #e7e7ef 49%, #cccddb);
  border: 1px solid #a3a6b8;
  border-radius: 26px 26px 49px 26px;
  box-shadow:
    inset 0 2px #fff,
    inset 0 -5px #23284038,
    0 8px 20px #2629500e;
}
@keyframes reveal {
  from {
    opacity: 0.3;
  }
  to {
    opacity: 1;
  }
}
@keyframes blink {
  50% {
    transform: translateX(4px);
  }
}
.console-stage .cross button:before {
  content: '';
  width: 12px;
  height: 7px;
  clip-path: polygon(0 100%, 50% 0, 100% 100%);
  background: currentColor;
}
.west:before {
  rotate: -90deg;
}
.east:before {
  rotate: 90deg;
}
.south:before {
  rotate: 180deg;
}
.console-stage .glass h1 {
  margin: 3px 0;
  font-size: clamp(39px, 6cqw, 64px);
  font-weight: 900;
  max-width: 92%;
  line-height: 1;
}
.console-stage .sticker b {
  white-space: nowrap;
  line-height: 1.1;
}
.console-stage .machine {
  height: clamp(330px, 32.5cqw, 444px);
  display: grid;
  grid-template-columns: 16% 1fr 16%;
  align-items: center;
  width: 100%;
}
.console-stage .monitor {
  position: relative;
  height: 100%;
  border-radius: 22px 22px 37px 22px;
  background: linear-gradient(148deg, #32354a, #191a28 73%);
  box-shadow:
    0 2px 1px #fff,
    0 -2px 2px #9597a6,
    inset 0 0 0 2px #10111e,
    inset 0 3px 0 #4d5262;
  padding: 15px 16px 29px;
}
.console-stage .glass {
  position: relative;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
  border-radius: 9px 9px 18px 9px;
  box-shadow:
    0 1px 1px #ffffff5c,
    0 -2px 1px #090b1d;
  background: #111438;
  color: #fff;
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  flex-direction: column;
  gap: 10px;
  padding: 0 0 29px 7%;
}
.console-stage .glass:after {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: 0;
  z-index: 2;
  box-shadow: inset 0 1px 6px #09061e8a;
  background:
    linear-gradient(120deg, #ffffff16 25%, transparent 25%),
    repeating-linear-gradient(#21143624 0 1px, transparent 1px 3px);
}
.console-stage .glass img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 68% center;
  z-index: -2;
  image-rendering: pixelated;
  animation: reveal 0.25s steps(5);
}
.console-stage .glass:before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(75deg, #111239c9, transparent 68%);
}
.console-stage .glass .serial {
  font: 900 13px var(--display-font);
  letter-spacing: 0.13em;
  text-shadow: 2px 2px #2c1a61;
  color: #ffdf80;
  display: flex;
  gap: 10px;
  align-items: center;
}
.console-stage .glass .desc {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-shadow: 0 1px 3px #101530;
}
.console-stage .startline {
  min-height: 44px;
  color: var(--text);
  background: #ffe36f;
  box-shadow:
    0 3px #be742d,
    0 5px #19132c,
    3px 0 #181936,
    -3px 0 #181936,
    0 -3px #181936;
  font-size: 15px;
  font-weight: 850;
  gap: 9px;
  padding: 0 17px;
  margin-top: 9px;
}
.console-stage .startline svg {
  animation: blink 1s steps(2) infinite;
}
.console-stage .monitor .chip {
  position: absolute;
  left: 29px;
  bottom: 8px;
  display: flex;
  align-items: center;
  gap: 7px;
  color: #b6b6ce;
  font: 600 9px/1.2 var(--display-font);
  letter-spacing: 0.12em;
}
.console-stage .chip:before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #78ffbc;
  box-shadow: 0 0 6px #6ef6b9;
}
.console-stage .stripe {
  position: absolute;
  right: 26px;
  bottom: 11px;
  width: 51%;
  height: 3px;
  background: linear-gradient(100deg, #484c62 0 84%, #ed503d 84% 89%, #edb536 89% 94%, #6a69eb 94%);
}
.console-stage .leftpad,
.console-stage .rightpad {
  position: relative;
  display: grid;
  place-items: center;
}
.console-stage .cross {
  --d: clamp(84px, 10cqw, 108px);
  position: relative;
  width: var(--d);
  height: var(--d);
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(3, 1fr);
}
.console-stage .cross:before {
  content: '';
  inset: -12%;
  position: absolute;
  border-radius: 50%;
  box-shadow:
    0 2px #fff,
    inset 0 2px 5px #62668046;
  background: linear-gradient(145deg, #c4c5d2, #eeeff3);
}
.console-stage .cross:after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(160deg, #4d5164, #232538 45%, #161727);
  clip-path: polygon(
    34% 0,
    66% 0,
    66% 34%,
    100% 34%,
    100% 66%,
    66% 66%,
    66% 100%,
    34% 100%,
    34% 66%,
    0 66%,
    0 34%,
    34% 34%
  );
  border-radius: 5px;
}
.console-stage .cross .pivot {
  position: relative;
  grid-area: 2/2;
  z-index: 2;
  background: linear-gradient(155deg, #101220, #363950);
  border-radius: 50%;
  margin: 12%;
  box-shadow: 0 1px 0 #fff3;
}
.console-stage .cross button {
  z-index: 2;
  color: #aaaebe;
  display: grid;
  place-items: center;
  position: relative;
}
.console-stage .cross .north {
  grid-area: 1/2;
}
.console-stage .cross .east {
  grid-area: 2/3;
}
.console-stage .cross .west {
  grid-area: 2/1;
}
.console-stage .cross .south {
  grid-area: 3/2;
}
.console-stage .cross button:after {
  content: '';
  position: absolute;
  inset: -6px;
}
.console-stage .padCaption {
  position: absolute;
  top: calc(100% + 28px);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #575971;
}
.console-stage .buttonsAB {
  display: flex;
  gap: clamp(7px, 1.65cqw, 19px);
  rotate: -29deg;
  border-radius: 64px;
  background: #cdced8;
  box-shadow:
    0 2px #fff,
    inset 0 2px 4px #787d925e;
  padding: 10px;
}
.console-stage .buttonsAB button {
  width: clamp(37px, 4.8cqw, 51px);
  height: auto;
  aspect-ratio: 1;
  border-radius: 50%;
  rotate: 29deg;
  background: linear-gradient(155deg, #ff7c5f, #f13326 68%);
  color: #fff5d4;
  box-shadow:
    0 4px 0 #a72523,
    0 6px 4px #0005,
    inset 0 2px 1px #ffc0a7,
    inset 0 -3px 3px #c82b19;
  font: 900 italic 21px Arial;
}
.console-stage .buttonsAB button:first-child {
  background: linear-gradient(155deg, #7674ff, #3636ba 68%);
  box-shadow:
    0 4px 0 #292668,
    0 6px 4px #0005,
    inset 0 2px 1px #a6abff,
    inset 0 -3px 3px #3532b6;
}
.console-stage .buttonsAB button:active {
  transform: translateY(4px);
  box-shadow: 0 1px 3px #101234ab;
}
.console-stage .vents {
  display: flex;
  gap: 6px;
  position: absolute;
  top: calc(100% + 77px);
  rotate: -16deg;
}
.console-stage .vents i {
  width: 4px;
  height: 32px;
  border-radius: 4px;
  background: #38384e;
  box-shadow:
    inset 0 2px 3px #101023,
    0 1px 1px #fff;
}
.console-stage .plastic-base {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 var(--hall-gutter);
}
.console-stage .selectrow {
  height: 63px;
  display: flex;
  align-items: center;
  gap: 26px;
}
.console-stage .selectrow button {
  font-size: 13px;
  min-height: 44px;
  font-weight: 750;
  gap: 9px;
}
.console-stage .selectrow button:before {
  content: '';
  width: 34px;
  height: 11px;
  display: inline-block;
  border-radius: 8px;
  background: linear-gradient(#646986, #363b54);
  box-shadow:
    0 -2px 1px #13152b,
    0 2px 2px #717480,
    0 3px 1px #fff;
}
.console-stage .carts {
  width: min(96%, 778px);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 11px;
  align-items: flex-end;
}
.console-stage .cart {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0;
  justify-content: flex-start;
  padding: 9px 9px 13px;
  border-radius: 6px 6px 4px 4px;
  background: linear-gradient(#b9bbcd, #e7e9ee);
  height: 107px;
  box-shadow:
    0 3px 0 #9091a2,
    0 4px 3px #0002,
    inset 0 2px 2px #fff;
  border: 1px solid #9799a8;
}
.console-stage .cart.selected {
  transform: translateY(-6px);
  background: linear-gradient(#363d5d, #242939);
  box-shadow:
    0 4px #151929,
    0 7px 4px #0004,
    inset 0 2px 2px #6c7599;
  border-color: #252640;
}
.console-stage .cart:before {
  content: '';
  width: 100%;
  background: repeating-linear-gradient(0deg, #74788d 0 1px, #fff2 1px 3px);
  height: 7px;
  margin-bottom: 6px;
}
.console-stage .sticker {
  width: 95%;
  flex: 1;
  display: flex;
  gap: 3px;
  border-radius: 2px;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 900;
  letter-spacing: -0.07em;
  color: #191937;
  box-shadow: inset 0 1px 2px #14182855;
  text-align: left;
}
.console-stage .sticker img {
  width: min(42%, 50px);
  height: auto;
}
@container spotlight (width >= 904px) {
  .console-stage .cart.long .sticker img {
    width: 36%;
  }
}
@container spotlight (width < 904px) {
  .console-stage .sticker {
    flex-direction: column;
    gap: 0;
  }
  .console-stage .sticker img {
    width: 41px;
  }
}
.console-stage .cart:after {
  content: '';
  position: absolute;
  bottom: 3px;
  width: 13px;
  height: 6px;
  background: #8c8ca2;
  clip-path: polygon(0 0, 100% 0, 50% 100%);
}
.console-stage .cart.selected:after {
  background: #e9eaef;
}
@media (hover: hover) {
  .console-stage .cart:hover {
    transform: translateY(-8px);
  }
  .console-stage .cross button:hover {
    color: #fff;
  }
  .console-stage .selectrow button:hover {
    color: var(--accent);
  }
}
@container spotlight (width < 800px) {
  .console-stage .sticker {
    flex-direction: column;
    gap: 0;
    font-size: 13px;
  }
  .console-stage .sticker img {
    width: 39px;
  }
  .console-stage .cart {
    padding: 7px 6px 12px;
  }
  .console-stage .buttonsAB {
    padding: 7px;
  }
}
@container spotlight (width < 665px) {
  .console-stage .machine {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 258px 126px;
    height: 384px;
    gap: 0 15%;
    padding-inline: 11px;
  }
  .console-stage .monitor {
    grid-area: 1/1/2/3;
    padding: 10px 10px 25px;
    border-radius: 18px 18px 30px 18px;
  }
  .console-stage .glass {
    padding: 0 0 18px 6%;
    gap: 5px;
  }
  .console-stage .glass .serial {
    font-size: 11px;
  }
  .console-stage .glass .desc {
    font-size: 11px;
  }
  .console-stage .startline {
    min-height: 44px;
    font-size: 13px;
    padding: 0 11px;
  }
  .console-stage .leftpad {
    grid-area: 2/1;
  }
  .console-stage .rightpad {
    grid-area: 2/2;
  }
  .console-stage .cross {
    --d: 84px;
  }
  .console-stage .padCaption,
  .console-stage .vents {
    display: none;
  }
  .console-stage .buttonsAB {
    gap: 13px;
    padding: 8px;
  }
  .console-stage .buttonsAB button {
    width: 43px;
  }
  .console-stage .selectrow {
    height: 45px;
    gap: 18px;
  }
  .console-stage .selectrow button {
    font-size: 12px;
    gap: 5px;
  }
  .console-stage .carts {
    display: flex;
    width: 100%;
    gap: 7px;
    justify-content: center;
  }

  .console-stage .sticker {
    font-size: 12px;
  }
  .console-stage .sticker img {
    width: 100%;
    max-width: 48px;
  }
  .console-stage .plastic-base {
    margin: 0 13px;
    gap: 13px;
  }
  .console-stage .monitor .stripe {
    width: 35%;
  }
}

@container spotlight (width < 665px) {
  .console-stage .glass h1 {
    font-size: 34px;
  }
  .console-stage .cart {
    padding: 8px 4px 12px;
    height: 104px;
    flex: 1 1 0;
  }
  .console-stage .sticker b {
    font-size: clamp(11px, 2.8cqw, 13px);
  }
  .console-stage .sticker {
    flex-direction: column;
  }
}
@container spotlight (width < 490px) {
  .console-stage .cart:last-child:not(.selected),
  .console-stage .cart:nth-child(4):has(+ .selected) {
    display: none;
  }
}
</style>
