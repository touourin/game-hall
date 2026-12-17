<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  ArrowRight, ChevronRight, Eye, LogIn, Plus, Settings2, UsersRound, X,
} from '@lucide/vue'
import type { ArcadeGameKey, ArcadeLobbyRoom, GameCatalogItem } from '../types/arcade'
import { gameRegistration } from '../game-platform/registry'
import { gameRuleLabels } from '../gameRules'
import AvatarImage from './AvatarImage.vue'
import { categoryForGame } from '../navigation'
import { roomArtwork } from '../roomArtwork'
import { appearance } from '../theme'
import { pixelHue } from './hall/featuredGames'
import PixelTitle from './hall/PixelTitle.vue'
import GameRuleSettings from './GameRuleSettings.vue'
import BaseModal from './ui/BaseModal.vue'

const props = defineProps<{
  game: GameCatalogItem
  gameKey: ArcadeGameKey
  rooms: ArcadeLobbyRoom[]
  modelValue: Record<string, unknown>
  mode: 'create' | 'join'
  roomCode: string
  roomName?: string
  initialAction?: 'create' | 'join'
  disabled?: boolean
  watchCount?: number
  activeRoom?: boolean
  roomHint?: string
  returning?: boolean
  statusLabel?: string
  guest?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, unknown>]
  'update:mode': [value: 'create' | 'join']
  'update:roomCode': [value: string]
  'update:roomName': [value: string]
  submit: []
}>()

const showWatch = defineModel<boolean>('showWatch', { default: false })
const nameDraft = ref('')
const createButton = ref<HTMLButtonElement>()
const joinInput = ref<HTMLInputElement | null>(null)
const ruleEditor = ref<'create' | 'edit' | null>(null)
const ruleDraft = ref<Record<string, unknown>>({})

const tagline = computed(() => gameRegistration(props.gameKey)?.presentation.launcher?.kicker || props.game.description)
const ruleLabels = computed(() => gameRuleLabels(props.gameKey, props.modelValue))
const selectedPublicRoom = computed(() => props.rooms.find(
  (room) => room.roomCode === props.roomCode.trim().toUpperCase(),
))
const totalWaitingPlayers = computed(() => props.rooms.reduce(
  (total, room) => total + room.playerCount,
  0,
))
const category = computed(() => categoryForGame(props.gameKey))
const banner = computed(() => roomArtwork(props.gameKey))

const hint = computed(() => props.roomHint || (props.activeRoom
  ? props.returning ? '将恢复你在此房间的座位和进度。' : '你已有一个房间，可在上方返回或退出后开始其他对局。'
  : ''))
const ready = computed(() => !props.statusLabel || props.statusLabel === '可用')
const summary = computed(() => [props.roomName, ...ruleLabels.value].filter(Boolean))
const settingsSummary = computed(() => summary.value.join(' · '))

watch(() => props.gameKey, () => { ruleEditor.value = null })

onMounted(() => {
  if (props.initialAction === 'create') openRuleEditor('create')
  if (props.initialAction === 'join') joinInput.value?.focus({ preventScroll: true })
})

function changeMode(mode: 'create' | 'join') {
  emit('update:mode', mode)
  void nextTick(() => (mode === 'join' ? joinInput : createButton).value?.focus())
}

async function chooseRoom(room: ArcadeLobbyRoom) {
  if (props.guest && room.allowsGuests === false) return
  emit('update:mode', 'join')
  emit('update:roomCode', room.roomCode)
  // Let the parent apply seat, guest and room-switch checks to this exact code.
  await nextTick()
  if (props.mode === 'join' && props.roomCode === room.roomCode && !props.disabled) {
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
  if (creating && props.disabled) return
  emit('update:roomName', nameDraft.value.trim())
  emit('update:modelValue', { ...ruleDraft.value })
  ruleEditor.value = null
  if (creating) {
    await nextTick()
    if (!props.disabled) emit('submit')
  }
}
</script>

<template>
  <section class="multiplayer-match-launcher" :class="appearance.id">
    <div class="match-hero">
      <img :key="banner" class="match-banner" :src="banner" alt=""
        :style="{ '--hue': pixelHue(gameKey) + 'deg' }" fetchpriority="high" />
      <div class="match-hero-copy">
        <div class="match-meta">
          <span>{{ category?.name ?? '社区游戏' }}</span>
          <UsersRound :size="16" /> {{ game.players }}
        </div>
        <h1>
          <PixelTitle v-if="appearance.id === 'console' && game.name.length <= 6" :name="game.name" />
          <template v-else>{{ game.name }}</template>
        </h1>
        <p>{{ tagline }}</p>
        <form class="adaptive-action-stack" @submit.prevent="emit('submit')">
          <template v-if="mode === 'create'">
            <div class="match-mode-control">
              <button ref="createButton" type="submit" class="match-primary-action adaptive-action-push"
                :disabled="disabled" data-ui-interaction="lift">
                <Plus :size="20" /> 创建房间
              </button>
              <button type="button" class="match-join-action" @click="changeMode('join')">
                <LogIn :size="19" /> 加入房间
              </button>
            </div>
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
              <button type="submit" class="active match-primary-action adaptive-action-push" :disabled="disabled">
                {{ returning ? '返回房间' : '加入房间' }} <ArrowRight :size="18" />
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
          <p v-if="hint" class="match-active-room-hint">{{ hint }}</p>
        </form>
      </div>
    </div>

    <section class="match-room-browser" aria-label="房间列表">
      <header>
        <button type="button" :aria-pressed="!showWatch" @click="showWatch = false">
          公开房间 <small>{{ rooms.length }}</small>
        </button>
        <button v-if="watchCount != null" type="button" :aria-pressed="showWatch" @click="showWatch = true">
          <Eye :size="17" /> 观战 <small>{{ watchCount }}</small>
        </button>
        <span class="match-status" :class="{ ready }" role="status">
          <i />{{ ready ? (totalWaitingPlayers ? totalWaitingPlayers + ' 人等待中' : '服务在线') : statusLabel }}
        </span>
      </header>
      <template v-if="!showWatch">
        <div v-if="rooms.length" class="match-room-list">
          <button v-for="room in rooms" :key="room.roomCode" type="button" class="match-room-item"
            :disabled="(guest && room.allowsGuests === false) || (!ready && statusLabel !== '已有房间')"
            @click="chooseRoom(room)">
            <AvatarImage class="match-room-avatar" :src="room.hostAvatarUrl" :name="room.hostName" />
            <span>
              <strong>{{ room.roomName || room.hostName + '的房间' }}</strong>
              <small>{{ room.roomCode }} · {{ room.playerCount }}/{{ room.maxPlayers }} 人{{ room.statsEligible === false ? ' · 休闲局' : '' }}</small>
            </span>
            <b>{{ guest && room.allowsGuests === false ? '需登录' : '加入' }}<ChevronRight :size="16" /></b>
          </button>
        </div>
        <div v-else class="match-room-empty">
          <UsersRound :size="32" :stroke-width="1.45" />
          <strong>还没有公开房间</strong>
          <span>创建房间后，可以邀请好友一起玩</span>
        </div>
      </template>
    </section>

    <BaseModal v-if="ruleEditor" :title="ruleEditor === 'create' ? '创建' + game.name + '房间' : game.name + '房间规则'" close-label="关闭房间设置"
      panel-class="match-rule-modal adaptive-dialog" mobile-sheet @close="ruleEditor = null">
      <div class="match-rule-body adaptive-scroll-region">
        <label class="match-name-field">房间名称
          <input v-model="nameDraft" maxlength="20" placeholder="选填，默认使用你的昵称" autocomplete="off"
            @keydown.enter.prevent="!$event.isComposing && ruleEditor === 'edit' && saveRules()" />
        </label>
        <GameRuleSettings v-model="ruleDraft" :game-key="gameKey" :guest-mode="guest" />
      </div>
      <template #footer>
        <span>全员离线后保留 3 分钟 · 开局后掉线保护 10 分钟</span>
        <button type="button" data-ui-interaction="lift" :disabled="ruleEditor === 'create' && disabled" @click="saveRules">
          {{ ruleEditor === 'create' ? '创建房间' : '保存设置' }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<style scoped>
.match-hero {
  position: relative;
  display: flex;
  isolation: isolate;
  overflow: hidden;
  align-items: center;
  min-height: clamp(392px, 43cqw, 522px);
  border-radius: var(--radius-panel);
  background: #111d30;
  color: #fff;
  box-shadow: 0 12px 44px #0001;
}
.match-banner, .match-hero::after {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
}
.match-banner { object-fit: cover; object-position: 70% 33%; }
.match-hero::after {
  content: '';
  background: linear-gradient(90deg, #020813bb, #04081276 35%, transparent 70%),
              linear-gradient(18deg, #02050f88, transparent 68%);
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #ffffff16;
}
.match-hero-copy { min-width: 0; padding: 42px 5.4%; width: min(68%, 680px); text-shadow: 0 2px 12px #0004; }
.match-meta, .match-mode-control, .match-join-strip, .match-mode-control button, .match-rule-summary button,
.match-join-strip button, .join-caption, .match-room-browser header, .match-room-browser header button,
.match-status, .match-room-item, .match-room-item b { display: flex; align-items: center; gap: 8px; }
.match-meta { font-size: 14px; font-weight: 550; color: #fffffff2; }
.match-meta span { margin-right: 8px; padding-right: 16px; border-right: 1px solid #ffffff63; }
.match-hero-copy h1 {
  font-size: clamp(50px, 6.5cqw, 82px); line-height: 1.1; letter-spacing: -.045em;
  text-wrap: balance; margin: 18px 0 14px -.04em; color: white; overflow-wrap: anywhere;
}
.match-hero-copy > p { color: #ffffffeb; margin: 0; font-size: 18px; line-height: 1.6; }
.match-hero form { margin-top: clamp(28px, 3.5cqw, 46px); gap: 8px; }
.match-mode-control { gap: 12px; }
.match-mode-control button, .match-join-strip button {
  justify-content: center; border: 0; border-radius: var(--radius-control); min-height: 52px; padding: 0 26px;
  font-size: 16px; font-weight: 630; cursor: pointer; white-space: nowrap;
}
.match-mode-control .match-primary-action, .match-join-strip button.active {
  color: #30210d; background: linear-gradient(115deg, #e4b773, #ffebbf, #ebbf81); box-shadow: inset 0 0 0 4px #b8895255;
}
.match-mode-control .match-join-action, .match-join-strip {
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
:global(.modal-card.match-rule-modal) {
  width: min(800px, 100%); display: flex; flex-direction: column; padding: 0;
  max-height: min(88dvh, 820px); background: var(--surface-primary); text-align: left; overflow: hidden;
}
:global(.modal-card.match-rule-modal > h2) { margin: 0; padding: 20px 60px 18px 22px; font-size: 20px; }
.match-rule-body {
  min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 20px;
  border-block: 1px solid var(--line);
}
.match-name-field { display: grid; gap: 10px; margin: 0 0 20px; font-weight: 600; color: var(--text); font-size: 15px; }
.match-name-field input { width: 100%; font-size: 16px; min-height: 48px; padding-inline: 12px; border: 1px solid var(--line-strong); border-radius: 13px; background: var(--surface-inset); color: var(--text); }
:global(.modal-card.match-rule-modal > footer) {
  align-items: center; justify-content: space-between; margin: 0; padding: 14px 20px max(14px, env(safe-area-inset-bottom));
  background: var(--surface-primary); color: var(--muted); font-size: 13px;
}
:global(.modal-card.match-rule-modal > footer button) {
  min-width: 132px; min-height: 44px; border: 0; border-radius: var(--radius-control); font-size: 15px;
  color: var(--primary-text); background: var(--primary-start); font-weight: 640; cursor: pointer;
}
@media (hover:hover) {
  .match-room-item:hover:not(:disabled) { background: var(--surface-raised); }
  .match-rule-summary button:hover { color: #fff; text-decoration: underline; }
  .match-mode-control .match-join-action:hover { background: #ffffff33; }
  .match-mode-control .match-primary-action:hover { filter: brightness(1.08); }
}
@media (prefers-reduced-motion:no-preference) {
  .match-banner { animation: arrive 1s ease-out; }
  .match-mode-control, .match-join-strip { animation: reveal .2s ease-out; }
  @keyframes arrive { from { opacity: .5; transform: scale(1.035); } }
  @keyframes reveal { from { opacity: .45; transform: translateY(4px); } }
}
@container (max-width: 720px) {
  .match-hero { align-items: end; min-height: clamp(372px, 106cqw, 460px); border-radius: var(--radius-panel); }
  .match-banner { object-position: 77% 34%; }
  .match-hero::after { background: linear-gradient(0deg, #030712f5 0%, #050a168c 43%, transparent 78%), linear-gradient(62deg, #0507138a, transparent 73%); }
  .match-hero-copy { width: 100%; padding: 38px 6% 16px; }
  .match-hero-copy h1 { font-size: clamp(40px, 11.5cqw, 55px); margin: 10px 0 8px; }
  .match-hero-copy > p { font-size: 15px; }
  .match-meta { font-size: 13px; }
  .match-hero form { margin-top: 24px; gap: 5px; }
  .match-mode-control { gap: 9px; }
  .match-mode-control button { min-height: 48px; padding: 0 12px; font-size: 15px; }
  .match-rule-summary button, .join-caption { font-size: 12px; gap: 6px; padding-inline: 0; }
  .match-room-browser header { gap: 20px; margin-top: 10px; }
  .match-room-browser header button { font-size: 16px; min-height: 54px; gap: 6px; }
  .match-status { font-size: 12px; }
}
@container (max-width: 480px) {
  .match-mode-control button { flex: 1; }
  .summary-extra { display: none; }
  .match-join-strip button { font-size: 14px; padding-inline: 10px; gap: 4px; }
  .match-join-strip input { letter-spacing: .03em; }
  .match-room-item { padding: 12px; }
  .match-room-empty { padding-top: 36px; font-size: 13px; }
}
@container (max-width: 340px) {
  .match-room-browser header { gap: 14px; }
  .match-room-browser header button { font-size: 15px; gap: 4px; }
  .match-mode-control button { gap: 5px; padding-inline: 6px; }
  .match-join-strip button svg { display: none; }
  .match-join-strip button:first-child svg { display: block; }
}
@media (max-width: 600px) {
  :global(.modal-card.match-rule-modal) { max-height: 93dvh; }
  :global(.modal-card.match-rule-modal > footer span) { display: none; }
  :global(.modal-card.match-rule-modal > footer button) { width: 100%; }
  .match-rule-body { padding: 14px; }
}

.lunar .match-hero-copy h1,
.lunar .match-mode-control button {
  font-family: var(--display-font);
  font-weight: 800;
  letter-spacing: var(--title-spacing);
}
.lunar .match-mode-control button { border-radius: 2px; }
.lunar .match-hero::after { box-shadow: inset 0 0 0 1px #ddc39255; }
.console .match-hero {
  border: 11px solid #25263d;
  border-bottom-width: 22px;
  box-shadow: inset 0 0 0 2px #10111e, 0 3px #a4a7b9;
}
.console .match-banner { image-rendering: pixelated; filter: hue-rotate(var(--hue)); }
.console .match-hero::before {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: 0;
  background: repeating-linear-gradient(#17153433 0 1px, transparent 1px 3px);
}
.console .match-hero-copy h1 { font-size: clamp(35px, 6cqw, 68px); }
.console .match-mode-control button { border-radius: 4px; }
.console .match-primary-action {
  color: #22223b;
  background: #ffe36f;
  box-shadow: 0 3px #be742d, 0 5px #19132c;
}
@container (max-width: 430px) {
  .console .match-hero { border-width: 6px; border-bottom-width: 14px; }
  .console .match-hero-copy { padding-inline: 4%; }
}

</style>
