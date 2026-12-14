<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { drawArena, drawMist, drawSkyline } from './hallScenes'

const props = defineProps<{ pixel: boolean; playing: boolean }>()
const canvas = ref<HTMLCanvasElement>()
let resize: ResizeObserver | undefined
let visibility: IntersectionObserver | undefined
let visible = true
let frame = 0
let time = 1.15
let last = 0
let paint: (() => void) | undefined

// Paint the skyline once per size. Keep the sprites on a low resolution grid.
function prepare() {
  const el = canvas.value
  if (!el?.clientWidth || !el.clientHeight) return
  const scale = props.pixel ? 1 / Math.max(1.8, el.clientWidth / 380) : 0.5
  el.width = Math.round(el.clientWidth * scale)
  el.height = Math.round(el.clientHeight * scale)
  const ctx = el.getContext('2d')
  if (!ctx) return
  if (props.pixel) {
    const sky = document.createElement('canvas')
    sky.width = el.width
    sky.height = el.height
    const bg = sky.getContext('2d')
    if (!bg) return
    drawSkyline(bg, sky.width, sky.height)
    paint = () => {
      ctx.drawImage(sky, 0, 0)
      drawArena(ctx, sky.width, sky.height, time)
    }
  } else {
    paint = () => drawMist(ctx, el.width, el.height, time)
  }
  paint()
}

function animate(now: number) {
  if (now - last >= (props.pixel ? 32 : 65)) {
    time += Math.min((now - last) / 1000, .08)
    last = now
    paint?.()
  }
  frame = requestAnimationFrame(animate)
}

function syncPlayback() {
  cancelAnimationFrame(frame)
  if (paint && props.playing && visible && !document.hidden) {
    last = performance.now()
    frame = requestAnimationFrame(animate)
  }
}

watch(() => props.playing, syncPlayback)

onMounted(() => {
  const el = canvas.value!
  prepare()
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(() => {
      prepare()
      syncPlayback()
    })
    resize.observe(el)
  }
  if (typeof IntersectionObserver !== 'undefined') {
    visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      syncPlayback()
    })
    visibility.observe(el)
  }
  document.addEventListener('visibilitychange', syncPlayback)
  syncPlayback()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resize?.disconnect()
  visibility?.disconnect()
  document.removeEventListener('visibilitychange', syncPlayback)
})
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" :class="{ pixel }" />
</template>

<style scoped>
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.pixel { image-rendering: pixelated; }
</style>
