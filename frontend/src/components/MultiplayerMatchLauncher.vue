<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  ArrowRight, ChevronRight, Compass, Eye, LogIn, Plus, Settings2, UsersRound, X,
} from '@lucide/vue'
import type { ArcadeGameKey, ArcadeLobbyRoom, GameCatalogItem } from '../types/arcade'
import { roomEntry } from '../game-platform/presentation/roomEntry'
import { gameRegistration } from '../game-platform/registry'
import type { BuiltinGameLocalPlay } from '../game-platform/types'
import { gameRuleLabels } from '../gameRules'
import AvatarImage from './AvatarImage.vue'
import { categoryForGame } from '../navigation'
import { appearance } from '../theme'
import GameEntryHero from './GameEntryHero.vue'
import GameEntryActions from './GameEntryActions.vue'
import GameRuleDialog from './GameRuleDialog.vue'

const pendingLabels = { connecting: '连接中', syncing: '待确认', busy: '处理中' }
const props = defineProps<{
  game: GameCatalogItem
  gameKey: ArcadeGameKey
  rooms: ArcadeLobbyRoom[]
  modelValue: Record<string, unknown>
  mode: 'create' | 'join'
  roomCode: string
  roomName?: string
  initialAction?: 'create' | 'join'
  localPlay?: BuiltinGameLocalPlay
  disabled?: boolean
  watchCount?: number
  hasRoom?: boolean
  playerRoomCode?: string | null
  roomHint?: string
  unavailable?: keyof typeof pendingLabels
  guest?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, unknown>]
  'update:mode': [value: 'create' | 'join']
  'update:roomCode': [value: string]
  'update:roomName': [value: string]
  submit: []
  startLocal: []
}>()

const showWatch = defineModel<boolean>('showWatch', { default: false })
const nameDraft = ref('')
const createButton = ref<HTMLButtonElement>()
const joinInput = ref<HTMLInputElement | null>(null)
const ruleEditor = ref<'create' | 'edit' | null>(null)
const ruleDraft = ref<Record<string, unknown>>({})

const tagline = computed(() => gameRegistration(props.gameKey)?.presentation.launcher?.kicker || props.game.description)
const ruleLabels = computed(() => gameRuleLabels(props.gameKey, props.modelValue))
const roomChoices = computed(() => props.rooms.map(room => ({ room, entry: roomEntry(room, props) })))
const code = computed(() => props.roomCode.trim().toUpperCase())
const choice = computed(() => roomChoices.value.find(({ room }) => room.roomCode === code.value))
const selectedPublicRoom = computed(() => choice.value?.room)
const joinBlocked = computed(() => props.mode === 'join' && !!choice.value?.entry.disabled)
const submitDisabled = computed(() => !!props.disabled || !!props.unavailable || joinBlocked.value)
const joinLabel = computed(() => {
  if (props.playerRoomCode === code.value) return '返回房间'
  return joinBlocked.value ? choice.value?.entry.label : '加入房间'
})
const totalWaitingPlayers = computed(() => props.rooms.reduce(
  (total, room) => total + room.playerCount,
  0,
))
const category = computed(() => categoryForGame(props.gameKey))

const statusLabel = computed(() => {
  if (props.unavailable) return pendingLabels[props.unavailable]
  if (props.hasRoom) return '已有房间'
  return totalWaitingPlayers.value ? totalWaitingPlayers.value + ' 人等待中' : '服务在线'
})
const summary = computed(() => [props.roomName, ...ruleLabels.value].filter(Boolean))
const settingsSummary = computed(() => summary.value.join(' · '))

onMounted(() => {
  if (props.initialAction === 'create') openRuleEditor('create')
  if (props.initialAction === 'join') joinInput.value?.focus({ preventScroll: true })
})

function changeMode(mode: 'create' | 'join') {
  emit('update:mode', mode)
  void nextTick(() => (mode === 'join' ? joinInput : createButton).value?.focus())
}

async function chooseRoom(room: ArcadeLobbyRoom) {
  emit('update:mode', 'join')
  emit('update:roomCode', room.roomCode)
  // Let the parent apply seat, guest and room-switch checks to this exact code.
  await nextTick()
  if (props.mode === 'join' && props.roomCode === room.roomCode && !submitDisabled.value) {
    emit('submit')
  } else {
    joinInput.value?.focus()
  }
}

function updateRoomCode(event: Event) {
  emit('update:roomCode', (event.target as HTMLInputElement).value.trim().toUpperCase())
}

function openRuleEditor(action: 'create' | 'edit') {
  nameDraft.value = props.roomName ?? ''
  ruleDraft.value = { ...props.modelValue }
  ruleEditor.value = action
}

async function saveRules() {
  const creating = ruleEditor.value === 'create'
  if (creating && submitDisabled.value) return
  emit('update:roomName', nameDraft.value.trim())
  emit('update:modelValue', { ...ruleDraft.value })
  ruleEditor.value = null
  if (creating) {
    await nextTick()
    if (!submitDisabled.value) emit('submit')
  }
}
</script>

<template>
  <section class="multiplayer-match-launcher" :class="appearance.id">
    <GameEntryHero :game="game" :description="tagline">
      <template #category>{{ category?.name ?? '社区游戏' }}</template>
      <form v-if="!showWatch" class="adaptive-action-stack" @submit.prevent="!submitDisabled && emit('submit')">
        <template v-if="mode === 'create'">
          <GameEntryActions :class="{ 'match-with-local': localPlay }">
            <button v-if="localPlay" type="button" class="match-local-action match-primary-action"
              data-ui-interaction="lift" @click="emit('startLocal')">
              <Compass :size="20" /> {{ localPlay.label }}
            </button>
            <button ref="createButton" type="submit" class="adaptive-action-push"
              :class="localPlay ? 'match-coop-action' : 'match-primary-action'"
              :disabled="submitDisabled" data-ui-interaction="lift">
              <Plus :size="20" /> {{ localPlay?.createLabel ?? '创建房间' }}
            </button>
            <button type="button" class="match-join-action" @click="changeMode('join')">
              <LogIn :size="19" /> 加入房间
            </button>
          </GameEntryActions>
          <div class="match-rule-summary">
            <button type="button" aria-haspopup="dialog" :title="settingsSummary" @click="openRuleEditor('edit')">
              <Settings2 :size="16" /> 房间设置
              <span>{{ summary.slice(0, 2).join(' · ') }}<span v-if="summary.length > 2" class="summary-extra"> · {{ summary.slice(2).join(' · ') }}</span></span>
              <ChevronRight :size="15" />
            </button>
          </div>
        </template>
        <template v-else>
          <div class="segmented-control match-join-strip" @keydown.esc="changeMode('create')">
            <button type="button" aria-label="取消加入" @click="changeMode('create')"><X :size="19" /></button>
            <input ref="joinInput" :value="roomCode" class="room-code-input" maxlength="8"
              placeholder="输入房间码" aria-label="房间码" autocomplete="off" autocapitalize="characters"
              spellcheck="false" @input="updateRoomCode" />
            <button type="submit" class="active match-primary-action adaptive-action-push" :disabled="submitDisabled">
              {{ joinLabel }} <ArrowRight :size="18" />
            </button>
          </div>
          <div class="join-caption">
            <template v-if="selectedPublicRoom">
              <AvatarImage class="match-room-avatar" :src="selectedPublicRoom.hostAvatarUrl" :name="selectedPublicRoom.hostName" />
              <span>{{ selectedPublicRoom.roomName || selectedPublicRoom.hostName + '的房间' }}</span>
              {{ selectedPublicRoom.playerCount }}/{{ selectedPublicRoom.maxPlayers }} 人
            </template>
            <template v-else>4–8 位房间码，不区分大小写</template>
          </div>
        </template>
        <p v-if="roomHint" class="match-active-room-hint">{{ roomHint }}</p>
      </form>
    </GameEntryHero>

    <slot name="saves" />

    <section class="match-room-browser" aria-label="房间列表">
      <header>
        <button type="button" :aria-pressed="!showWatch" @click="showWatch = false">
          公开房间 <small>{{ rooms.length }}</small>
        </button>
        <button v-if="watchCount != null" type="button" :aria-pressed="showWatch" @click="showWatch = true">
          <Eye :size="17" /> 观战 <small>{{ watchCount }}</small>
        </button>
        <span class="match-status" :class="{ ready: !unavailable && !hasRoom }" role="status">
          <i />{{ statusLabel }}
        </span>
      </header>
      <template v-if="!showWatch">
        <div v-if="rooms.length" class="match-room-list">
          <button v-for="{ room, entry } in roomChoices" :key="room.roomCode" type="button" class="match-room-item"
            :disabled="!!unavailable || entry.disabled"
            @click="chooseRoom(room)">
            <AvatarImage class="match-room-avatar" :src="room.hostAvatarUrl" :name="room.hostName" />
            <span>
              <strong>{{ room.roomName || room.hostName + '的房间' }}</strong>
              <small>{{ room.roomCode }} · {{ room.playerCount }}/{{ room.maxPlayers }} 人{{ room.statsEligible === false ? ' · 休闲局' : '' }}</small>
            </span>
            <b>{{ entry.label }}<ChevronRight :size="16" /></b>
          </button>
        </div>
        <div v-else class="match-room-empty">
          <UsersRound :size="32" :stroke-width="1.45" />
          <strong>还没有公开房间</strong>
          <span>创建房间后，可以邀请好友一起玩</span>
        </div>
      </template>
    </section>

    <GameRuleDialog
      v-if="ruleEditor"
      v-model="ruleDraft"
      :game-key="gameKey"
      :guest="guest"
      :title="ruleEditor === 'create' ? '创建' + game.name + '房间' : game.name + '房间规则'"
      :confirm-label="ruleEditor === 'create' ? '创建房间' : '保存设置'"
      :disabled="ruleEditor === 'create' && submitDisabled"
      close-label="关闭房间设置"
      @close="ruleEditor = null"
      @confirm="saveRules"
    >
      <label class="match-name-field">房间名称
        <input v-model="nameDraft" maxlength="20" placeholder="选填，默认使用你的昵称" autocomplete="off"
          @keydown.enter.prevent="!$event.isComposing && ruleEditor === 'edit' && saveRules()" />
      </label>
      <template #note>全员离线后保留 3 分钟 · 开局后掉线保护 10 分钟</template>
    </GameRuleDialog>
  </section>
</template>

<style scoped>
.match-join-strip, .match-rule-summary button,
.match-join-strip button, .join-caption, .match-room-browser header, .match-room-browser header button,
.match-status, .match-room-item, .match-room-item b { display: flex; align-items: center; gap: 8px; }
.match-hero form { margin-top: clamp(28px, 3.5cqw, 46px); gap: 8px; }
.match-mode-control.match-with-local {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  width: min(100%, 500px);
  gap: 10px;
}
.match-with-local button { padding-inline: 8px; }
.match-with-local .match-coop-action { background: #12483ede; border-color: #83e4d6aa; color: #effffa; }
.match-join-strip button {
  justify-content: center; border: 0; border-radius: var(--radius-control); min-height: 52px; padding: 0 26px;
  font-size: 16px; font-weight: 630; cursor: pointer; white-space: nowrap;
}
.match-join-strip button.active {
  color: #30210d; background: linear-gradient(115deg, #e4b773, #ffebbf, #ebbf81); box-shadow: inset 0 0 0 4px #b8895255;
}
.match-join-strip {
  color: #fff; background: #332f3c55; backdrop-filter: blur(18px) saturate(1.25);
  border: 1px solid #ffffff63;
}
.match-rule-summary button, .match-room-browser header button {
  padding: 0; background: transparent; border: none; color: inherit; cursor: pointer;
}
.match-rule-summary button, .join-caption, .match-active-room-hint {
  padding-inline: 4px; min-height: 40px; color: #ffffffed; font-size: 13px; text-align: left;
  white-space: nowrap; max-width: 100%;
}
.match-rule-summary button > span, .join-caption span, .match-room-item strong {
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis; min-width: 0;
}
.match-rule-summary button > span { border-left: 1px solid #ffffff59; padding-left: 10px; margin-left: 2px; }
.match-rule-summary svg { flex-shrink: 0; }
.match-hero .match-join-strip { width: min(100%, 375px); gap: 6px; border-radius: var(--radius-card); padding: 4px; margin: 0; }
.match-join-strip button:first-child { color: #fff; padding: 0; flex: 0 0 42px; }
.match-join-strip button { min-height: 44px; padding-inline: 16px; font-size: 15px; }
.match-join-strip input {
  width: 0; flex: 1; min-width: 0; padding: 0; border: 0; background: transparent;
  box-shadow: none; outline: 0; font-size: 17px; color: #fff; letter-spacing: .1em; font-weight: 600;
}
.match-join-strip input::placeholder { color: #fffd; font-weight: 400; letter-spacing: 0; font-size: 15px; }
.match-join-strip:focus-within { outline: 2px solid #fffb; outline-offset: 3px; }
.join-caption .match-room-avatar { width: 24px; height: 24px; }
.match-active-room-hint { min-height: 0; white-space: normal; margin: 0; }
.match-room-browser header { gap: 30px; margin-top: 22px; border-bottom: 1px solid var(--line); }
.match-room-browser header button {
  position: relative; min-height: 60px; font-size: 18px; color: var(--muted); font-weight: 600;
}
.match-room-browser header button[aria-pressed=true] { color: var(--text); }
.match-room-browser header button[aria-pressed=true]::after {
  content: ''; position: absolute; bottom: -1px; inset-inline: 0; height: 2px; border-radius: 4px; background: currentColor;
}
.match-room-browser header small { font-size: 13px; font-weight: 550; font-variant-numeric: tabular-nums; }
.match-status { margin-left: auto; color: var(--muted); font-size: 13px; }
.match-status i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.match-status.ready i { background: #27b980; box-shadow: 0 0 0 4px #27b9801a; }
.match-room-empty { display: grid; justify-items: center; gap: 7px; padding: 44px 0; color: var(--muted); font-size: 14px; }
.match-room-empty strong { font-size: 17px; font-weight: 560; color: var(--text-soft); margin-top: 7px; }
.match-room-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 315px), 1fr)); gap: 12px; margin-top: 18px; }
.match-room-item {
  min-width: 0; gap: 14px; padding: 16px; background: var(--surface-primary); border: 1px solid var(--line);
  border-radius: 18px; text-align: left; cursor: pointer;
}
.match-room-avatar { width: 46px; height: 46px; border-radius: 50%; flex-shrink: 0; }
.match-room-item > span { display: grid; gap: 4px; min-width: 0; font-size: 15px; color: var(--text); }
.match-room-item small { color: var(--muted); font-size: 13px; }
.match-room-item b { gap: 1px; margin-left: auto; font-size: 14px; color: var(--accent); white-space: nowrap; }
.multiplayer-match-launcher button:disabled { opacity: .55; cursor: default; }
.match-name-field { display: grid; gap: 10px; margin: 0 0 20px; font-weight: 600; color: var(--text); font-size: 15px; }
.match-name-field input { width: 100%; font-size: 16px; min-height: 48px; padding-inline: 12px; border: 1px solid var(--line-strong); border-radius: 13px; background: var(--surface-inset); color: var(--text); }
@media (hover:hover) {
  .match-room-item:hover:not(:disabled) { background: var(--surface-raised); }
  .match-rule-summary button:hover { color: #fff; text-decoration: underline; }
}
@media (prefers-reduced-motion:no-preference) {
  .match-mode-control, .match-join-strip { animation: reveal .2s ease-out; }
  @keyframes reveal { from { opacity: .45; transform: translateY(4px); } }
}
@container (max-width: 720px) {
  .match-hero form { margin-top: 24px; gap: 5px; }
  .match-rule-summary button, .join-caption { font-size: 12px; gap: 6px; padding-inline: 0; }
  .match-room-browser header { gap: 20px; margin-top: 10px; }
  .match-room-browser header button { font-size: 16px; min-height: 54px; gap: 6px; }
  .match-status { font-size: 12px; }
}
@container (max-width: 835px) {
  .match-mode-control.match-with-local { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .match-with-local .match-local-action { grid-column: 1 / -1; }
}
@container (max-width: 480px) {
  .summary-extra { display: none; }
  .match-join-strip button { font-size: 14px; padding-inline: 10px; gap: 4px; }
  .match-join-strip input { letter-spacing: .03em; }
  .match-room-item { padding: 12px; }
  .match-room-empty { padding-top: 36px; font-size: 13px; }
}
@container (max-width: 340px) {
  .match-with-local button { gap: 5px; padding-inline: 4px; font-size: 14px; }
  .match-room-browser header { gap: 14px; }
  .match-room-browser header button { font-size: 15px; gap: 4px; }
  .match-join-strip button svg { display: none; }
  .match-join-strip button:first-child svg { display: block; }
}
.console .match-join-strip button.active {
  color: #22223b;
  background: #ffe36f;
  box-shadow: 0 3px #be742d, 0 5px #19132c;
}
</style>
