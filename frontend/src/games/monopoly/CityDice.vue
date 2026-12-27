<script setup lang="ts">
defineProps<{ values: number[] | null, rolling: boolean }>()

const pips = [
  [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9],
]
</script>

<template>
  <div
    class="dice"
    :class="{ rolling }"
    :aria-hidden="!values"
    :aria-label="values ? '骰子点数 ' + values.join(' + ') : undefined"
    role="img"
  >
    <div v-for="(value, i) in values ?? [5, 4]" :key="i" class="die">
      <div class="cube" :class="'show-' + value">
        <span
          v-for="(dots, index) in pips" :key="index" class="face"
          :class="{ front: value === index + 1, top: (value === 3 ? 6 : value === 4 ? 1 : 3) === index + 1 }"
        >
          <i v-for="dot in dots" :key="dot" :style="{ gridArea: Math.ceil(dot / 3) + ' / ' + ((dot - 1) % 3 + 1) }" />
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dice {
  --side: clamp(28px, 7.2cqi, 62px);
  --half: calc(var(--side) * .493);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: calc(var(--side) * .67);
  filter: drop-shadow(0 6px 4px #073c5585);
  padding: calc(var(--side) * .16) 0;
}
.die { width: var(--side); height: var(--side); transform: rotate(-14deg) rotateX(-18deg) rotateY(23deg); transform-style: preserve-3d; }
.die + .die { transform: rotate(13deg) rotateX(-20deg) rotateY(-23deg); }
.cube { width: 100%; height: 100%; transform-style: preserve-3d; transform: rotateX(var(--x, 0deg)) rotateY(var(--y, 0deg)); }
.show-2 { --y: -90deg; }
.show-3 { --x: -90deg; }
.show-4 { --x: 90deg; }
.show-5 { --y: 90deg; }
.show-6 { --y: 180deg; }
.face {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(3, 1fr);
  place-items: center;
  backface-visibility: hidden;
  background: linear-gradient(145deg, #fff2d4, #ddbd8d);
  box-shadow: inset 0 0 0 1px #f3e1c3, inset 0 0 4px #c2975688;
  padding: 11%;
  border-radius: 14%;
  transform: translateZ(var(--half));
}
.face.front { background: linear-gradient(150deg, #fff 22%, #fff0d3 95%); }
.face.top { background: white; box-shadow: inset 0 0 0 1px #fff5e5; }
.face:nth-child(2) { transform: rotateY(90deg) translateZ(var(--half)); }
.face:nth-child(3) { transform: rotateX(90deg) translateZ(var(--half)); }
.face:nth-child(4) { transform: rotateX(-90deg) translateZ(var(--half)); }
.face:nth-child(5) { transform: rotateY(-90deg) translateZ(var(--half)); }
.face:nth-child(6) { transform: rotateY(180deg) translateZ(var(--half)); }
.face i { width: 76%; aspect-ratio: 1; border-radius: 50%; background: #244164; box-shadow: inset 0 1.5px 2px #0a152577; }
.face:first-child i, .face:nth-child(4) i { background: #f4453c; }
.face:first-child i { width: 145%; }
.rolling .cube { animation: toss .52s cubic-bezier(.15,.6,.3,1); }
.rolling .die + .die .cube { animation-direction: reverse; animation-timing-function: ease-in; }
@keyframes toss {
  0% { transform: rotateX(calc(var(--x, 0deg) - 360deg)) rotateY(calc(var(--y, 0deg) - 720deg)); }
  42% { scale: 1.3; translate: 0 -60%; }
  80% { scale: .95; translate: 0 8%; }
  100% { transform: rotateX(var(--x, 0deg)) rotateY(var(--y, 0deg)); }
}
</style>
