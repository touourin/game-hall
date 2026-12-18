<script setup lang="ts">
import { computed } from 'vue'
import { Bot, Crown, Eye, WifiOff } from '@lucide/vue'
import AvatarImage from './AvatarImage.vue'

const props = withDefaults(defineProps<{
  avatarUrl?: string | null
  name: string
  seat: number
  host?: boolean
  bot?: boolean
  botDifficulty?: string
  guest?: boolean
  connected?: boolean
  waiting?: boolean
  ready?: boolean
  leftRoom?: boolean
  disconnectForfeited?: boolean
  disconnectForfeitAt?: string | null
  self?: boolean
  perspective?: boolean
}>(), {
  avatarUrl: null,
  host: false,
  bot: false,
  botDifficulty: '',
  guest: false,
  connected: true,
  leftRoom: false,
  disconnectForfeited: false,
  disconnectForfeitAt: null,
  self: false,
  perspective: false,
})

const statusLabel = computed(() => {
  if (props.leftRoom) return '已退出'
  if (props.connected && props.waiting && !props.bot && !props.host) return props.ready ? '已准备' : '未准备'
  if (props.connected) return '在线'
  if (props.disconnectForfeited) return '掉线弃权'
  if (props.disconnectForfeitAt) return '离线，10 分钟后弃权'
  return '离线'
})
</script>

<template>
  <article
    class="room-player-seat"
    :class="{
      surface: !waiting,
      'lobby-seat': waiting,
      'room-player-seat--self': self,
      'room-player-seat--perspective': perspective,
      'room-player-seat--offline': !connected || leftRoom,
    }"
  >
    <span v-if="!waiting" class="room-player-seat-number">{{ seat + 1 }}</span>
    <span class="room-player-seat-avatar-wrap">
      <span v-if="waiting && bot && !avatarUrl" class="room-player-seat-avatar lobby-bot">
        <Bot :size="24" />
      </span>
      <AvatarImage
        v-else
        class="room-player-seat-avatar"
        :src="avatarUrl"
        :name="name"
        :fallback="waiting ? undefined : seat + 1"
      />
      <span v-if="waiting" class="lobby-number">{{ seat + 1 }}</span>
      <i :class="{ offline: !connected }" aria-hidden="true" />
    </span>

    <span class="room-player-seat-copy">
      <strong :title="name">{{ name }}</strong>
      <small v-if="!waiting || host || bot">
        <Crown v-if="host" :size="12" />
        <Eye v-else-if="perspective" :size="12" />
        <WifiOff v-else-if="!connected" :size="12" />
        {{ bot ? `AI · ${botDifficulty || '普通'}` : host ? '房主' : '玩家' }}
        <template v-if="guest">{{ waiting ? '·游客' : ' · 游客' }}</template>
        <template v-if="perspective"> · 观战视角</template>
      </small>
    </span>

    <span v-if="!waiting || !connected || (!host && !bot)"
      class="room-player-seat-status" :class="{ offline: !connected, pending: waiting && !ready }">
      <span v-if="waiting && guest && !host && !bot" class="guest-tag">游客</span>
      <span>{{ statusLabel }}</span>
    </span>

    <span v-if="$slots.actions" class="room-player-seat-actions">
      <slot name="actions" />
    </span>
  </article>
</template>

<style scoped>
.room-player-seat {
  position: relative;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  flex: 0 0 var(--player-card-width);
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 76px;
  border-radius: var(--radius-card);
  padding: 10px 11px;
  background:
    var(--panel-sheen),
    linear-gradient(155deg, var(--surface-glass), var(--surface-primary));
  box-shadow:
    var(--shadow-contact),
    inset 0 1px 0 color-mix(in srgb, var(--panel-highlight) 44%, transparent),
    inset 0 -12px 24px color-mix(in srgb, var(--panel-shadow) 24%, transparent);
}

.room-player-seat::after {
  inset: 4px;
  border: 1px solid color-mix(in srgb, var(--line-bright) 13%, transparent);
  border-radius: calc(var(--radius-card) - 4px);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--panel-highlight) 24%, transparent);
  content: '';
  pointer-events: none;
}

.room-player-seat--self,
.room-player-seat--perspective {
  border-color: color-mix(in srgb, var(--accent) 56%, var(--line));
  box-shadow:
    inset 3px 0 0 var(--accent),
    0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent),
    var(--shadow-contact);
}

.room-player-seat--offline {
  opacity: .66;
}

.room-player-seat-number {
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  border: 1px solid var(--line);
  border-radius: 50%;
  color: var(--muted);
  background: var(--surface-inset);
  font-size: 10px;
  font-weight: 850;
}

.room-player-seat-avatar-wrap {
  position: relative;
  width: 42px;
  height: 42px;
}

.room-player-seat-avatar {
  width: 100%;
  height: 100%;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--line));
  border-radius: 50%;
  background: var(--surface-raised);
  box-shadow: var(--shadow-contact, 0 4px 12px rgba(0, 0, 0, .14));
}

.room-player-seat-avatar-wrap > i {
  position: absolute;
  right: -1px;
  bottom: 0;
  width: 10px;
  height: 10px;
  border: 2px solid var(--surface-elevated);
  border-radius: 50%;
  background: var(--green);
}

.room-player-seat-avatar-wrap > i.offline {
  background: var(--muted);
}

.room-player-seat-copy {
  min-width: 0;
}

.room-player-seat-copy strong,
.room-player-seat-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-player-seat-copy strong {
  font-size: 13px;
}

.room-player-seat-copy small {
  margin-top: 4px;
  color: var(--muted);
  font-size: 9px;
}

.room-player-seat-copy svg {
  color: var(--accent);
  vertical-align: -2px;
}

.room-player-seat-status {
  border: 1px solid color-mix(in srgb, var(--green) 24%, var(--line));
  border-radius: 999px;
  padding: 5px 7px;
  color: var(--green);
  background: color-mix(in srgb, var(--green) 8%, transparent);
  font-size: 8px;
  font-weight: 800;
  white-space: nowrap;
}

.room-player-seat-status.offline {
  border-color: var(--line);
  color: var(--muted);
  background: var(--surface-inset);
}

.room-player-seat-actions {
  display: flex;
}

@container (max-width: 500px) {
  .room-player-seat {
    grid-template-columns: auto auto minmax(0, 1fr);
  }

  .room-player-seat-status,
  .room-player-seat-actions {
    grid-column: 2 / -1;
    justify-self: start;
  }
}

.lobby-seat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  box-shadow: none;
  background: none;
  border: none;
  font-size: 12px;
}
.lobby-seat::after { content: none; }
.lobby-seat .room-player-seat-avatar-wrap {
  width: var(--seat-size);
  height: var(--seat-size);
  margin-bottom: 5px;
}
.lobby-seat.room-player-seat--self .room-player-seat-avatar {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.lobby-bot { display: grid; place-items: center; color: var(--accent); }
.lobby-number {
  position: absolute;
  bottom: -2px;
  left: -3px;
  min-width: 20px;
  padding: 0 4px;
  border-radius: 12px;
  color: var(--accent-contrast);
  background: var(--accent);
  font-size: 11px;
  font-weight: 600;
  line-height: 20px;
}
.lobby-seat .room-player-seat-copy {
  max-width: 100%;
  text-align: center;
  padding: 1px 3px;
  border-radius: 5px;
  background: var(--name-plate);
}
.lobby-seat .room-player-seat-copy strong { font-size: 12px; }
.lobby-seat.room-player-seat--self strong { color: var(--accent); }
:root[data-theme="console"] .lobby-seat .room-player-seat-avatar { border-radius: 12px; }
.lobby-seat .room-player-seat-avatar { border-color: var(--line-strong); }
.lobby-seat .room-player-seat-copy small { font-size: 11px; }
.lobby-seat .room-player-seat-status {
  max-width: 100%;
  white-space: normal;
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  font-size: 11px;
  font-weight: 500;
  text-align: center;
  border: none;
  background: var(--name-plate);
  padding: 1px 2px;
}
.lobby-seat .pending { color: var(--muted); }
.lobby-seat .guest-tag { margin-right: 3px; color: var(--muted); }
.lobby-seat .room-player-seat-actions {
  position: absolute;
  top: -10px;
  left: calc(50% + var(--action-side, 1) * (var(--seat-size) / 2 - 2px));
  transform: translateX(-50%);
}
.lobby-seat :deep(.kick-player-button) {
  width: 30px;
  border-radius: 50%;
  color: var(--muted);
  border: 1px solid var(--line);
  background: var(--surface-raised);
}
.lobby-seat :deep(.kick-player-button:hover) { color: var(--red); }
@container (max-width: 410px) {
  .lobby-seat .room-player-seat-copy small svg { display: none; }
  .lobby-seat :deep(.kick-player-button) { width: 28px; }
}
</style>
