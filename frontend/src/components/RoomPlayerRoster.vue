<script setup lang="ts">
import { computed } from 'vue'
import { Gamepad2, MoonStar, Plus } from '@lucide/vue'
import { appearance } from '../theme'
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

// Show enough empty places to start, then one more until the table is full.
const openSeats = computed(() => Math.max(props.missingPlayers, props.availableSeats > 0 ? 1 : 0))
const seatCount = computed(() => props.players.length + openSeats.value)
const roundTable = computed(() => props.waiting && seatCount.value >= 2 && seatCount.value <= 10)
const selfIndex = computed(() => Math.max(0, props.players.findIndex(player => player.id === props.selfId)))

function seatPosition(index: number) {
  if (!roundTable.value) return undefined
  // Rotate the seating plan without changing the server's seat numbers.
  const angle = (index - selfIndex.value) * 2 * Math.PI / seatCount.value
  const x = -Math.sin(angle)
  const y = Math.cos(angle)
  // Keep the remove control on the side away from the name immediately above.
  return { '--x': x, '--y': y, '--action-side': x * y > 0.01 ? -1 : 1 }
}

const columns = computed(() => {
  if (props.waiting) return Math.max(1, Math.min(5, seatCount.value))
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
      <h2>房间玩家 <span v-if="!roundTable">{{ players.length }} / {{ players.length + availableSeats }}</span></h2>
      <slot name="details" />
    </header>
    <div class="seat-layout" :class="{ 'round-table': roundTable, crowded: seatCount > 6 }">
      <div v-if="roundTable" class="felt" aria-live="polite">
        <MoonStar v-if="appearance.id === 'lunar'" :size="32" />
        <Gamepad2 v-else :size="34" />
        <strong>{{ players.length }} <small>/ {{ players.length + availableSeats }}</small></strong>
        <span>{{ missingPlayers ? '还差 ' + missingPlayers + ' 人开局' : '人数已达标' }}</span>
      </div>
      <RoomPlayerSeat
        v-for="(player, index) in players"
        :style="seatPosition(index)"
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
        :ready="player.ready"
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
        <button v-for="seat in openSeats" :style="seatPosition(players.length + seat - 1)" :key="`open-${seat}`" type="button"
          class="open-seat" aria-label="邀请玩家加入房间" @click="emit('invite')">
          <span><Plus :size="22" /></span><small>邀请</small>
        </button>
      </template>
    </div>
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
  .arcade-player-strip:not(.lobby-roster) :deep(.room-player-seat) {
    flex-basis: calc(33.333333% - 6.667px);
  }
}

@media (max-width: 620px), (orientation: landscape) and (max-height: 600px) and (max-width: 980px) {
  .arcade-player-strip:not(.lobby-roster) :deep(.room-player-seat) {
    flex-basis: calc(50% - 5px);
  }
}

@media (max-width: 430px) {
  .arcade-player-strip:not(.lobby-roster) :deep(.room-player-seat) {
    flex-basis: 100%;
  }
}

.seat-layout { display: contents; }
.lobby-roster {
  container: roster / inline-size;
  display: grid;
  grid-area: players;
  grid-template-columns: repeat(var(--seat-columns), minmax(0, 1fr));
  align-content: center;
  align-items: center;
  gap: 10px 4px;
  min-width: 0;
  padding: 0 clamp(10px, 2cqw, 24px) 18px;
  --seat-size: clamp(44px, 5cqw, 56px);
  --name-plate: #091225ee;
}
.lobby-roster-heading, .lobby-ai { grid-column: 1 / -1; }
.lobby-roster-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 36px;
}
.lobby-roster-heading h2 { margin: 0; font: 700 16px var(--display-font); }
.lobby-roster-heading h2 span { margin-left: 6px; color: var(--muted); font-size: 14px; }
.round-table {
  display: block;
  position: relative;
  grid-column: 1 / -1;
  isolation: isolate;
  width: min(100%, 465px);
  height: clamp(335px, 98cqw, 412px);
  justify-self: center;
  --chair-width: clamp(66px, 20cqw, 95px);
}
.round-table.crowded {
  --chair-width: clamp(63px, 18cqw, 82px);
  --seat-size: clamp(44px, 11cqw, 52px);
  height: 510px;
}
.round-table > :deep(.lobby-seat), .round-table .open-seat {
  position: absolute;
  width: var(--chair-width);
  top: calc(50% + (50% - 55px) * var(--y));
  left: calc(50% + (50% - var(--chair-width) / 2) * var(--x));
  transform: translate(-50%, -50%);
}
.felt {
  position: absolute;
  inset: 15% 12% 18%;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 5px;
  color: var(--accent);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, #172f50, #07172f 73%);
  border: 4px double var(--accent);
  box-shadow: 0 0 0 4px #060d1e, 0 0 0 5px #dabb8780, 0 15px 40px #0005;
  pointer-events: none;
}
.felt::after {
  position: absolute;
  content: '';
  inset: 7px;
  border: 2px dotted #f4ce9299;
  border-radius: inherit;
}
.felt strong { font: 800 32px/1.2 var(--display-font); font-variant-numeric: tabular-nums; }
.felt small { font-size: 16px; }
.felt span { font-size: 13px; }
:root[data-theme="console"] .felt {
  background: repeating-linear-gradient(transparent 0 3px, #0002 3px 4px), #202746;
  border: 6px solid #464b69;
  border-radius: 38%;
  color: #ffde82;
  box-shadow: 0 2px #fff, inset 0 4px 14px #070e2a;
}
:root[data-theme="console"] .felt::after { border: 1px dashed #e7b748; }
.open-seat {
  display: grid;
  justify-items: center;
  gap: 7px;
  padding: 0 0 18px;
  background: none;
  border: none;
  color: var(--text-soft);
  font-size: 12px;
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
:root[data-theme="console"] .open-seat span { border-radius: 12px; box-shadow: var(--shadow-contact); }
@container roster (max-width: 420px) {
  .round-table { --seat-size: 44px; }
  .round-table.crowded { height: 502px; }
  .felt strong { font-size: 26px; }
  .felt span { font-size: 12px; }
  .felt svg { width: 25px; height: 25px; }
}
@media (max-width: 849px) {
  .lobby-roster { padding: 0 6px; gap: 3px 0; }
  .lobby-roster-heading { padding-inline: 7px; }
}
@media (min-width: 850px) {
  :root[data-theme="console"] .lobby-roster-heading {
    padding-inline: 12px;
    border-radius: 10px;
    background: #f3f4ffc9;
  }
}
.open-seat small { background: var(--name-plate); border-radius: 4px; padding: 1px 5px; font-size: 12px; }
:root[data-theme="console"] .lobby-roster { --name-plate: #f4f4ff; }
:root[data-theme="console"] .open-seat { color: #242541; }
:root[data-theme="console"] .open-seat span { background: #ecedf6; }
</style>
