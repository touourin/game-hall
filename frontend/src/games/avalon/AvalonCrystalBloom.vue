<script setup lang="ts">
import type { RoleSkinId } from './roleSkins'

defineProps<{ skin: RoleSkinId }>()
</script>

<template>
  <span v-if="skin === 'grail-myth'" class="crystal-bloom" aria-hidden="true">
    <span v-for="i in 6" :key="i" class="petal" />
    <span v-for="i in 4" :key="'star-' + i" class="glint" />
  </span>
</template>

<style scoped>
.crystal-bloom {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #fff8de9c, inset 0 0 16px #fff4c952;
}
/* The light moves along the rim. The face and the artwork stay still. */
.crystal-bloom::before {
  content: '';
  position: absolute;
  inset: 0;
  padding: 2px;
  border-radius: inherit;
  background: linear-gradient(125deg, #ffdfa0, #fff, #a7efff, #dac3ff, #fff, #ffdfa0);
  background-size: 350% 100%;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
.glint, .petal { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .crystal-bloom::before { animation: prism 5s ease-in-out alternate infinite; }
  .petal {
    display: block;
    position: absolute;
    top: 0;
    left: var(--x);
    width: 3.6%;
    aspect-ratio: 1 / 1.65;
    border-radius: 90% 12% 88% 23%;
    background: linear-gradient(122deg, #fff, #ffecf7e6 48%, #d3abff8c 52%, #fff);
    box-shadow: 0 0 5px #e9bcff96, inset 1px 0 1px #fff9d1;
    animation: flutter var(--duration) linear var(--delay) infinite;
  }
  .petal:nth-child(1) { --x: 5%; --delay: -4s; --duration: 7s; }
  .petal:nth-child(2) { --x: 13%; --delay: -1s; --duration: 9s; }
  .petal:nth-child(3) { --x: 2%; --delay: -6s; --duration: 8s; }
  .petal:nth-child(4) { --x: 83%; --delay: -3s; --duration: 8s; }
  .petal:nth-child(5) { --x: 93%; --delay: -7s; --duration: 10s; }
  .petal:nth-child(6) { --x: 87%; --delay: -6s; --duration: 6s; }
  .glint {
    display: block;
    position: absolute;
    width: 6%;
    aspect-ratio: 1;
    background: radial-gradient(closest-side, #fff, #ffecac77 28%, transparent);
    animation: twinkle 4s ease-in-out infinite;
  }
  .glint::before {
    content: '';
    position: absolute;
    inset: 0;
    background: white;
    clip-path: polygon(50% 0, 55% 44%, 100% 50%, 55% 56%, 50% 100%, 45% 56%, 0 50%, 45% 44%);
  }
  .glint:nth-last-child(1) { top: 11%; left: 84%; animation-delay: -1s; }
  .glint:nth-last-child(2) { top: 37%; left: 7%; animation-delay: -2.3s; }
  .glint:nth-last-child(3) { top: 58%; left: 73%; animation-delay: -3.3s; }
  .glint:nth-last-child(4) { top: 62%; left: 23%; animation-delay: -.2s; }
}
@keyframes flutter {
  0% { transform: translate(0, -100%) rotate(14deg); opacity: 0; }
  16% { opacity: .85; }
  32% { transform: translate(118%, 440%) rotateY(65deg) rotate(-65deg); }
  60% { transform: translate(-74%, 910%) rotateY(160deg) rotate(-145deg); opacity: .75; }
  85%, 100% { transform: translate(0, 1210%) rotateY(240deg) rotate(-210deg); opacity: 0; }
}
@keyframes twinkle {
  0%, 48%, 100% { transform: scale(.2) rotate(0); opacity: 0; }
  23% { transform: scale(1.2) rotate(32deg); opacity: 1; }
}
@keyframes prism { to { background-position: 100% 50%; } }
</style>
