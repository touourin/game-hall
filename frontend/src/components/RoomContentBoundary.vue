<script setup lang="ts">
import { onErrorCaptured, ref, watch } from 'vue'
import UiButton from './ui/UiButton.vue'

const props = defineProps<{ roomKey: string }>()
const failed = ref(false)
const attempt = ref(0)
onErrorCaptured((error) => {
  console.error('Room content failed to render', error)
  failed.value = true
  return false
})
function retry() { attempt.value += 1; failed.value = false }
watch(() => props.roomKey, retry)
</script>

<template>
  <section v-if="failed" class="surface room-content-error" role="alert">
    <p>房间画面加载失败，你的座位仍然保留。可以重试，或使用上方按钮返回游戏入口、退出房间。</p>
    <UiButton @click="retry">重新加载画面</UiButton>
  </section>
  <slot v-else :key="attempt" />
</template>

<style scoped>
.room-content-error { padding: 20px; margin: 18px 0; }
</style>
