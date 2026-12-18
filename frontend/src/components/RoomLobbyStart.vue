<script setup lang="ts">
import { computed } from 'vue'
import { Play } from '@lucide/vue'
import type { ArcadeSnapshot } from '../types/arcade'
import UiButton from './ui/UiButton.vue'

const props = defineProps<{
  snapshot: ArcadeSnapshot
  missingPlayers: number
  message?: string | null
  disabled: boolean
  ready?: boolean
}>()
const emit = defineEmits<{ start: []; ready: [value: boolean] }>()

const waitingForReady = computed(() => props.snapshot.players.filter(
  player => !player.isBot && (!player.connected || (!player.isHost && !player.ready)),
))
const isHost = computed(() => props.snapshot.self.id === props.snapshot.hostId)
const lobbyStatus = computed(() => {
  if (props.message) return props.message
  if (props.missingPlayers) return `还需要 ${props.missingPlayers} 名玩家`
  if (waitingForReady.value.length) return `还有 ${waitingForReady.value.length} 名玩家未准备或离线`
  if (!isHost.value) return '等待房主开始'
  return props.snapshot.actions.canStart ? '玩家已到齐，可以开始' : '等待满足开局条件'
})
</script>

<template>
  <section class="room-start" aria-label="开局准备">
    <div role="status">
      <h2>{{ isHost ? '开局准备' : '我的准备状态' }}</h2>
      <p>{{ lobbyStatus }}</p>
    </div>
    <UiButton
      v-if="isHost"
      class="room-start-button"
      variant="primary"
      :disabled="!snapshot.actions.canStart || disabled"
      @click="emit('start')"
    >
      <Play :size="16" fill="currentColor" /> 开始{{ snapshot.gameName }}
    </UiButton>
    <UiButton
      v-else
      class="room-ready-button"
      :variant="ready ? 'secondary' : 'primary'"
      :disabled="disabled"
      @click="emit('ready', !ready)"
    >
      {{ ready ? '取消准备' : '准备' }}
    </UiButton>
  </section>
</template>

<style scoped>
.room-start {
  display: flex;
  padding: 18px 22px;
  background: var(--surface);
  border-radius: 22px;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 16px;
}
h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
}
p { color: var(--muted); font-size: 13px; line-height: 1.5; margin: 5px 0 0; }
.room-start .ui-button {
  min-height: 46px;
  border-radius: 24px;
  font-size: 15px;
  box-shadow: none;
  white-space: normal;
}
.room-start .ui-button:disabled { background: var(--surface-raised); border: none; color: var(--muted); opacity: 1; }
@media (max-width: 849px) {
  .room-start { flex-direction: row; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 16px; }
  .room-start .ui-button { flex-shrink: 0; max-width: 52%; padding: 0 14px; font-size: 14px; }
  h2 { font-size: 16px; }
  .room-start p { font-size: 12px; }
}

.room-start h2 { font-family: var(--display-font); letter-spacing: var(--title-spacing); }
.room-start .ui-button { border-radius: var(--radius-control); }
:root[data-theme="console"] .room-start .ui-button:not(:disabled) { box-shadow: 0 3px #242567; }

</style>
