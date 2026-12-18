<script setup lang="ts">
import { ref, watchPostEffect } from 'vue'

const props = defineProps<{ name: string }>()
const canvas = ref<HTMLCanvasElement>()
const painted = ref(false)
const font = '800 32px "PingFang SC", "Microsoft YaHei", sans-serif'

// Quantize the actual system glyphs on a small grid so the title also works
// for Chinese names without shipping a full CJK bitmap font.
watchPostEffect(() => {
  const el = canvas.value
  if (!el || typeof CanvasRenderingContext2D === 'undefined') return
  const ctx = el.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  const name = props.name
  // Leave enough pixels between the strokes of dense characters such as 棋.
  // The outline is added after quantization so it doesn't fill the counters.
  ctx.font = font
  ctx.letterSpacing = '3px'
  const width = Math.ceil(ctx.measureText(name).width) + 5
  // Keep a wrapping text fallback for plugin titles too long for a single line.
  if (width > 10 * el.height) {
    painted.value = false
    return
  }
  if (el.width !== width) {
    el.width = width
    ctx.font = font
    ctx.letterSpacing = '3px'
  }
  el.style.width = `${1.25 * width / el.height}em`
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.fillText(name, 2, 31)
  const pixels = ctx.getImageData(0, 0, el.width, el.height).data
  ctx.clearRect(0, 0, el.width, el.height)
  const layers = [
    [3, 2, '#141137'],
    [2, 1, '#ef674d'],
    [0, 1, '#251449'],
    [0, 0, '#fff8d4'],
  ] as const
  for (const [dy, radius, color] of layers) {
    ctx.fillStyle = color
    const size = radius * 2 + 1
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 115)
        ctx.fillRect(((i / 4) % el.width) - radius, Math.floor(i / 4 / el.width) - radius + dy, size, size)
    }
  }
  painted.value = true
})
</script>

<template>
  <span :class="{ painted }">{{ name }}</span>
  <canvas v-show="painted" ref="canvas" aria-hidden="true" height="42" />
</template>

<style scoped>
canvas {
  image-rendering: pixelated;
  display: block;
  height: auto;
  max-width: 100%;
}
.painted {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
</style>
