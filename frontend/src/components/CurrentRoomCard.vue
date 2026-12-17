<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import type { ArcadeGameKey } from '../types/arcade'
import { useArcadeStore } from '../stores/arcade'
import { gameCatalogItem } from '../gameCatalog'
import { roomExitPolicy } from '../game-platform/presentation/roomExit'
import UiButton from './ui/UiButton.vue'
import RoomExitButton from './RoomExitButton.vue'

const props = defineProps<{ entryGame?: ArcadeGameKey }>()
const emit = defineEmits<{ resume: [] }>()
const arcade = useArcadeStore()
const otherGame = computed(() => props.entryGame && arcade.activeGame && props.entryGame !== arcade.activeGame)
const gameName = computed(() => (
  arcade.membership?.gameName ?? gameCatalogItem(arcade.activeGame)?.name ?? '当前游戏'
))
const status = computed(() => {
  if (arcade.membershipStatus !== 'ready') return '房间状态待确认'
  const member = arcade.membership
  if (member?.mode === 'spectator') return '观战中'
  if (member?.phase === 'lobby') return member.isSolo ? '待开始' : '等待玩家'
  if (member?.phase === 'finished') return '已结束'
  return member ? '对局中' : '房间状态待确认'
})
const returnDeadline = computed(() => {
  const expiresAt = arcade.membership?.offlineExpiresAt
  if (!expiresAt || arcade.membershipStatus !== 'ready') return ''
  return new Date(expiresAt).toLocaleTimeString('zh-CN', { hour12: false })
})
const unavailable = computed(() => !arcade.canEnter)
const exitPolicy = computed(() => arcade.membership ? roomExitPolicy(arcade.membership) : null)
const exitTarget = computed(() => arcade.exitTarget())
const syncNotice = computed(() => {
  if (!arcade.connected) return '网络尚未连接，可以继续浏览大厅。'
  if (arcade.membershipStatus === 'error') return '暂时无法确认当前房间，请重试。'
  return '正在确认房间状态…'
})
</script>

<template>
  <section v-if="arcade.activeRoomCode" class="surface current-room-card" aria-label="当前房间">
    <div class="current-room-copy">
      <RotateCcw :size="22" aria-hidden="true" />
      <div>
        <small>{{ otherGame ? '其他游戏的房间 · ' : '' }}{{ status }}</small>
        <strong>{{ gameName }}</strong>
        <span>房间 {{ arcade.activeRoomCode }}</span>
        <span v-if="returnDeadline">全员离线 · {{ returnDeadline }} 前可返回</span>
      </div>
    </div>
    <div class="current-room-actions">
      <UiButton variant="primary" :disabled="unavailable" @click="emit('resume')">返回房间</UiButton>
      <RoomExitButton
        appearance="button"
        :policy="exitPolicy"
        :target="exitTarget"
        :busy="unavailable"
        :allow-detach="false"
        @leave="arcade.leaveRoom"
        @abandon="arcade.abandonRoom"
      />
    </div>
  </section>
  <section v-if="arcade.membershipStatus !== 'ready'" class="surface room-sync-notice" role="status">
    <span>{{ syncNotice }}</span>
    <UiButton v-if="arcade.connected && arcade.membershipStatus === 'error'" @click="arcade.syncActiveRoom">重新确认</UiButton>
  </section>
</template>

<style scoped>
.current-room-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  padding: 16px;
}

.current-room-copy {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.current-room-copy > svg {
  flex-shrink: 0;
  color: var(--accent);
}

.current-room-copy > div {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}

.current-room-copy small {
  width: 100%;
  color: var(--accent);
}

.current-room-copy span {
  color: var(--muted);
  font-size: 12px;
}

.current-room-actions {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}

.room-sync-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px;
  margin-bottom: 18px;
  color: var(--muted);
}

@media (max-width: 520px) {
  .current-room-card {
    align-items: stretch;
    flex-direction: column;
  }

  .current-room-actions > :deep(button) {
    flex: 1;
  }
}
</style>
