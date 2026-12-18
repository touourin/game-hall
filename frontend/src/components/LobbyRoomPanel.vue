<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Plus } from '@lucide/vue'
import type { ArcadeLobbyRoom } from '../types/arcade'
import { roomEntry } from '../game-platform/presentation/roomEntry'
import AvatarImage from './AvatarImage.vue'

const props = defineProps<{
  rooms: ArcadeLobbyRoom[]
  connected: boolean
  guest?: boolean
  playerRoomCode?: string | null
}>()
defineEmits<{ open: [room: ArcadeLobbyRoom]; browse: [] }>()
const expanded = ref(false)
const visibleRooms = computed(() => {
  const rooms = expanded.value ? props.rooms : props.rooms.slice(0, 3)
  return rooms.map(room => ({ room, entry: roomEntry(room, props) }))
})
</script>

<template>
  <section class="lobby-room-panel" aria-label="实时房间">
    <header class="hall-section-header">
      <h2>
        公开房间
        <small><i v-if="connected && rooms.length"></i>{{ !connected ? '重连中' : rooms.length ? '在线' : '暂无房间' }}</small>
      </h2>
      <button v-if="rooms.length > 3" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
        {{ expanded ? '收起' : `全部 ${rooms.length} 间` }}<ChevronRight :size="16" />
      </button>
      <button v-else type="button" @click="$emit('browse')"><Plus :size="15" />选游戏开房</button>
    </header>
    <div v-if="rooms.length" class="lobby-room-list">
      <button
        v-for="{ room, entry } in visibleRooms" :disabled="!connected || entry.disabled" :key="room.roomCode" type="button"
        class="lobby-room-row" data-ui-interaction="lift" @click="$emit('open', room)"
      >
        <AvatarImage class="host" :src="room.hostAvatarUrl" :name="room.hostName" />
        <span class="room-name">
          <strong>{{ room.gameName }}</strong>
          <span>{{ room.roomName || `${room.hostName}的房间` }} · {{ entry.status }}</span>
        </span>
        <span class="room-count"><b>{{ room.playerCount }}</b>/{{ room.maxPlayers }}</span>
        <ChevronRight :size="16" />
      </button>
    </div>
  </section>
</template>

<style scoped>
h2 i {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin: 0 5px 2px 2px;
  border-radius: 50%;
  background: var(--green);
}
h2 small { color: var(--muted); font-size: 13px; font-weight: 400; letter-spacing: 0; }
.lobby-room-list { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px; }
.lobby-room-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 78px;
  padding: 10px 20px;
  border: 0;
  border-radius: var(--radius-card);
  background: var(--surface-primary);
  box-shadow: var(--hall-card-shadow);
  color: var(--muted);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.lobby-room-row:hover { background: var(--surface-strong); }
.host { flex: none; width: 44px; height: 44px; border-radius: 50%; background: var(--surface-raised); }
.room-name { min-width: 0; display: grid; gap: 4px; }
.room-name > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.room-name strong { color: var(--text); font-size: 16px; font-weight: 600; }
.room-count { margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap; }
.room-count b { font-size: 15px; color: var(--text-soft); font-weight: 500; }
.lobby-room-row > svg { flex: none; }
@media (max-width: 960px) {
  .lobby-room-list { grid-template-columns: repeat(2, minmax(0,1fr)); }
}
@media (max-width: 679px) {
  .lobby-room-list { grid-template-columns: 1fr; gap: 0; background: var(--surface-primary); border-radius: 18px; box-shadow: var(--hall-card-shadow); }
  .lobby-room-row { min-height: 69px; padding: 0 16px; gap: 11px; background: transparent; position: relative; box-shadow: none; }
  .lobby-room-row + .lobby-room-row::before {
    content: '';
    position: absolute;
    inset: 0 0 auto 66px;
    height: 1px;
    background: var(--line);
  }
  .room-name { gap: 2px; font-size: 12px; }
  .room-name strong { font-size: 15px; }
  .host { width: 39px; height: 39px; }
}
</style>
