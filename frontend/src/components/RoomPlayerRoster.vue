<script setup lang="ts">
import { computed } from 'vue'
import { Plus } from '@lucide/vue'
import type { ArcadeAiConfig, ArcadePlayer } from '../types/arcade'
import RoomAiSeatControl from './RoomAiSeatControl.vue'
import RoomKickButton from './RoomKickButton.vue'
import RoomPlayerSeat from './RoomPlayerSeat.vue'

const props = withDefaults(defineProps<{
  players: ArcadePlayer[]
  waiting?: boolean
  missingPlayers?: number
  selfId: string
  perspectivePlayerId?: string | null
  canKickPlayers?: boolean
  canAddAiPlayer?: boolean
  availableSeats?: number
  ai?: ArcadeAiConfig | null
  busy?: boolean
}>(), {
  perspectivePlayerId: null,
  canKickPlayers: false,
  canAddAiPlayer: false,
  availableSeats: 0,
  missingPlayers: 0,
  ai: null,
  busy: false,
})

const emit = defineEmits<{
  invite: []
  kick: [playerId: string]
  addAi: [difficulty: string]
}>()

const columns = computed(() => {
  if (props.waiting) return Math.max(1, Math.min(5, props.players.length + props.missingPlayers))
  const playerCount = props.players.length + (props.canAddAiPlayer ? 1 : 0)
  if (playerCount <= 5) return Math.max(1, playerCount)
  if (playerCount === 6) return 3
  return Math.ceil(playerCount / 2)
})

const stripStyle = computed(() => {
  if (props.waiting) return { '--seat-columns': columns.value }
  const widthPercent = Number((100 / columns.value).toFixed(6))
  const gapCorrection = Number((10 * (columns.value - 1) / columns.value).toFixed(3))
  return {
    '--player-card-width': `calc(${widthPercent}% - ${gapCorrection}px)`,
  }
})

function aiDifficultyLabel(difficulty?: string | null): string {
  if (!difficulty) return '普通'
  return props.ai?.difficulties.find(
    (option) => option.key === difficulty,
  )?.label ?? difficulty
}
</script>

<template>
  <section
    class="arcade-player-strip"
    :class="waiting ? 'lobby-roster' : 'surface'"
    :data-player-columns="columns"
    :style="stripStyle"
    aria-label="房间玩家"
  >
    <header v-if="waiting" class="lobby-roster-heading">
      <h2>房间玩家 <span>{{ players.length }} / {{ players.length + availableSeats }}</span></h2>
      <slot name="details" />
    </header>
    <RoomPlayerSeat
      v-for="player in players"
      :key="player.id"
      :avatar-url="player.avatarUrl"
      :name="player.name"
      :seat="player.seat"
      :host="player.isHost"
      :bot="player.isBot"
      :bot-difficulty="aiDifficultyLabel(player.botDifficulty)"
      :guest="player.isGuest"
      :connected="player.connected"
      :waiting="waiting"
      :left-room="player.leftRoom"
      :disconnect-forfeited="player.disconnectForfeited"
      :disconnect-forfeit-at="player.disconnectForfeitAt"
      :self="player.id === selfId"
      :perspective="player.id === perspectivePlayerId"
    >
      <template v-if="canKickPlayers && player.id !== selfId" #actions>
        <RoomKickButton
          :player-name="player.name"
          :busy="busy"
          @confirm="emit('kick', player.id)"
        />
      </template>
    </RoomPlayerSeat>
    <template v-if="waiting">
      <button v-for="seat in missingPlayers" :key="`open-${seat}`" type="button"
        class="open-seat" aria-label="邀请玩家加入房间" @click="emit('invite')">
        <span><Plus :size="22" /></span> 邀请
      </button>
    </template>
    <RoomAiSeatControl
      v-if="canAddAiPlayer"
      :class="{ 'lobby-ai': waiting }"
      :config="ai"
      :available-seats="availableSeats"
      :busy="busy"
      @add="emit('addAi', $event)"
    />
  </section>
</template>

<style scoped>
.arcade-player-strip:not(.lobby-roster) {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-bottom: 24px;
  padding: 43px 14px 14px;
  border-color: color-mix(in srgb, var(--line-strong) 65%, var(--line));
}

.arcade-player-strip:not(.lobby-roster)::before {
  position: absolute;
  top: 14px;
  right: 16px;
  left: 16px;
  height: 17px;
  border-bottom: 1px solid var(--instrument-line);
  color: var(--accent);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .08em;
  content: '房间座位  ·  SEAT ARRAY';
}

.arcade-player-strip:not(.lobby-roster)::after {
  position: absolute;
  inset: 4px;
  border: 1px solid color-mix(in srgb, var(--line-bright) 11%, transparent);
  border-radius: calc(var(--radius-panel) - 4px);
  content: '';
  pointer-events: none;
}

@media (max-width: 860px) {
  .arcade-player-strip > :deep(.room-player-seat) {
    flex-basis: calc(33.333333% - 6.667px);
  }
}

@media (max-width: 620px), (orientation: landscape) and (max-height: 600px) and (max-width: 980px) {
  .arcade-player-strip > :deep(.room-player-seat) {
    flex-basis: calc(50% - 5px);
  }
}

@media (max-width: 430px) {
  .arcade-player-strip > :deep(.room-player-seat) {
    flex-basis: 100%;
  }
}

.lobby-roster {
  --seat-size: clamp(46px, 6cqw, 66px);
  display: grid;
  grid-template-columns: repeat(var(--seat-columns), minmax(0, 1fr));
  align-content: space-between;
  grid-template-rows: auto minmax(auto, 1fr);
  align-items: start;
  gap: 18px 4px;
  min-width: 0;
  padding: 18px 24px 16px;
  border-radius: 22px;
  background: var(--surface);
}
.lobby-roster > :deep(.lobby-seat), .open-seat { align-self: center; }
.lobby-roster-heading, .lobby-ai { grid-column: 1 / -1; }
.lobby-roster-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 40px;
}
.lobby-roster-heading h2 { font-size: 18px; margin: 0; font-weight: 650; }
.lobby-roster-heading h2 span {
  margin-left: 6px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.open-seat {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 0 0 18px;
  background: transparent;
  border: none;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.open-seat span {
  display: grid;
  place-items: center;
  width: var(--seat-size);
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px dashed var(--line-strong);
  background: var(--surface-inset);
  transition: background .18s, border-color .18s;
}
.open-seat:hover { color: var(--accent); }
.open-seat:hover span { background: var(--surface-raised); border-color: currentColor; }
@container (max-width: 620px) {
  .lobby-roster { padding: 10px 14px; gap: 14px 3px; }
  .lobby-roster-heading h2 { font-size: 16px; }
  .open-seat { font-size: 12px; }
}
@container (max-width: 315px) {
  .lobby-roster { --seat-size: 40px; padding-inline: 10px; }
}
</style>
