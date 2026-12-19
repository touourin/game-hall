<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { History, Settings, Trophy } from '@lucide/vue'
import type { AccountProfile } from '../account'
import type { ArcadeGameKey, ArcadeRoomSwitch, GameCatalogItem } from '../types/arcade'
import { useArcadeStore } from '../stores/arcade'
import LeaderboardModal from '../components/LeaderboardModal.vue'
import StatsModal from '../components/StatsModal.vue'
import GameHomeHeader from '../components/GameHomeHeader.vue'
import FriendButton from '../components/friends/FriendButton.vue'
import SoloChallengeLauncher from '../components/SoloChallengeLauncher.vue'
import SpectatorBrowser from '../components/SpectatorBrowser.vue'
import MultiplayerMatchLauncher from '../components/MultiplayerMatchLauncher.vue'
import { defaultGameRules } from '../gameRules'
import { isSoloGameKey } from '../gameCatalog'
import { gameRegistration } from '../game-platform/registry'
import type { SavedGameTarget } from '../game-platform/types'
import { roomExitPolicy } from '../game-platform/presentation/roomExit'
import CurrentRoomCard from '../components/CurrentRoomCard.vue'
import ConfirmModal from '../components/ui/ConfirmModal.vue'

const props = withDefaults(defineProps<{
  game: GameCatalogItem
  account: AccountProfile
  initialAction?: 'create' | 'join'
  invitedRoom?: string
  backLabel?: string
}>(), { invitedRoom: '', backLabel: '返回游戏分类' })
const emit = defineEmits<{
  back: []
  settings: []
  roomEntered: [payload: { gameKey: ArcadeGameKey; roomCode: string }]
  resumeRoom: []
}>()
const arcade = useArcadeStore()
const mode = ref<'create' | 'join'>(props.invitedRoom || props.initialAction === 'join' ? 'join' : 'create')
const invitedCode = props.invitedRoom.toUpperCase()
const roomCode = ref(invitedCode)
const roomName = ref('')
const watchTab = ref<boolean>()
const showStats = ref(false)
const showLeaderboard = ref(false)
const gameKey = computed(() => props.game.key as ArcadeGameKey)
const rules = ref<Record<string, unknown>>(defaultGameRules(gameKey.value))
const isSolo = computed(() => isSoloGameKey(props.game.key))
const registration = computed(() => gameRegistration(gameKey.value))
const localPlay = computed(() => props.invitedRoom ? undefined : registration.value?.presentation.localPlay)
const savesComponent = computed(() => props.invitedRoom ? undefined : registration.value?.presentation.savedGamesComponent)
const playingLocally = ref(false)
let localTrigger: HTMLElement | null = null

function startLocal() {
  if (!localPlay.value) return
  localTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
  playingLocally.value = true
}

async function closeLocal() {
  playingLocally.value = false
  await nextTick()
  localTrigger?.focus({ preventScroll: true })
  localTrigger = null
}

const statsMode = computed(
  () => registration.value?.records?.modeFromRules?.(rules.value),
)
const canSpectate = computed(
  () => registration.value?.capabilities.spectators ?? true,
)
const gameRooms = computed(() =>
  arcade.availableRooms.filter((room) => room.gameKey === props.game.key),
)
const rooms = computed(() => gameRooms.value.filter(
  (room) => (room.phase ?? 'lobby') === 'lobby',
))
const playerRoomCode = computed(() =>
  !arcade.isSpectating && arcade.activeGame === gameKey.value ? arcade.activeRoomCode : null,
)
const watchRooms = computed(() => gameRooms.value.filter(
  (room) => room.watchable && room.roomCode !== playerRoomCode.value,
))
const showWatch = computed({
  get: () => canSpectate.value && (watchTab.value ?? watchRooms.value.some(room => room.roomCode === invitedCode)),
  set: (value: boolean) => { watchTab.value = value },
})
const joiningOwnRoom = computed(() => !isSolo.value && mode.value === 'join'
  && playerRoomCode.value === roomCode.value.trim().toUpperCase())
const unavailable = computed(() => {
  if (!arcade.connected) return 'connecting'
  if (arcade.membershipStatus !== 'ready') return 'syncing'
  if (!arcade.canEnter) return 'busy'
  return undefined
})
const canSubmit = computed(
  () => arcade.canEnter && (!arcade.activeRoomCode || joiningOwnRoom.value || !!arcade.switchTarget) && (
    isSolo.value || mode.value === 'create' || roomCode.value.trim().length >= 4
  ),
)
const roomHint = computed(() => {
  if (!arcade.activeRoomCode) return ''
  if (joiningOwnRoom.value) return '将恢复你在此房间的座位和进度。'
  if (arcade.isSpectating) return '成功进入新房间后将自动退出观战。'
  if (!arcade.switchTarget) return '正在确认原房间状态…'
  if (!arcade.switchTarget.abandon) return `进入新房间后，将自动释放房间 ${arcade.activeRoomCode} 的座位。`
  return `你在房间 ${arcade.activeRoomCode} 还有座位，确认换房后才会退出。`
})
type WatchTarget = { roomCode: string; playerId: string }
type EntryTarget = WatchTarget | SavedGameTarget
const switchConfirmation = ref<{
  entry?: EntryTarget
  target: ArcadeRoomSwitch
  title: string
  description: string
  confirmLabel: string
} | null>(null)

watch(
  [mode, roomCode, gameKey, () => props.account.id, () => props.invitedRoom,
    () => arcade.connected, () => arcade.switchTarget?.membership_version],
  () => { switchConfirmation.value = null },
)

function canRequest(entry?: EntryTarget) {
  if (!entry) return canSubmit.value
  if ('saveId' in entry && (!savesComponent.value || !entry.saveId)) return false
  return arcade.canEnter
}

function requestEntry(entry?: EntryTarget) {
  if (!canRequest(entry)) return
  const sameRoom = !entry ? joiningOwnRoom.value
    : 'saveId' in entry ? !!entry.roomCode && entry.roomCode === playerRoomCode.value
    : arcade.isSpectating && arcade.activeRoomCode === entry.roomCode
  if (sameRoom || !arcade.activeRoomCode) return submit(undefined, entry)
  const member = arcade.membership
  const target = arcade.switchTarget
  if (!member || !target) return
  if (!target.abandon) return submit(target, entry)
  const { confirmation } = roomExitPolicy(member)
  const destination = entry && 'saveId' in entry ? `继续存档「${entry.name}」`
    : entry ? `观战${props.game.name}房间 ${entry.roomCode}`
    : isSolo.value ? `开始新的${props.game.name}挑战`
    : mode.value === 'create' ? `创建新的${props.game.name}房间`
    : `加入${props.game.name}房间 ${roomCode.value.trim().toUpperCase()}`
  const consequence = !confirmation ? '换房后将释放原座位。'
    : member.isSolo ? '换房会放弃本次挑战，未完成的进度不会保留。'
    : `换房后，你将在原对局中${confirmation.confirmLabel}，无法再返回本局。`
  switchConfirmation.value = {
    target, entry,
    title: `确认${destination}？`,
    description: `你还在${member.gameName}房间 ${member.roomCode}。${consequence}`,
    confirmLabel: confirmation?.confirmLabel ?? '退出并换房',
  }
}

function confirmSwitch() {
  const saved = switchConfirmation.value
  if (!saved || !canRequest(saved.entry)
    || saved.target.membership_version !== arcade.switchTarget?.membership_version) return
  switchConfirmation.value = null
  return submit(saved.target, saved.entry)
}

async function submit(switchFrom?: ArcadeRoomSwitch, entry?: EntryTarget) {
  const key = props.game.key as ArcadeGameKey
  if (entry && 'saveId' in entry) {
    // Keep the selected save out of the player's next new-game rules and room name.
    if (entry.roomCode) {
      if (!await arcade.joinRoom(key, entry.roomCode, switchFrom)) return
    } else {
      const options = { saveId: entry.saveId }
      const created = switchFrom
        ? await arcade.createRoom(key, options, '', switchFrom)
        : await arcade.createRoom(key, options)
      if (!created) return
    }
  } else if (entry) {
    if (!await arcade.watchRoom(key, entry.roomCode, entry.playerId, switchFrom)) return
  } else if (isSolo.value || mode.value === 'create') {
    const normalizedRoomName = roomName.value.trim()
    const created = switchFrom || normalizedRoomName
      ? await arcade.createRoom(key, rules.value, normalizedRoomName, switchFrom)
      : await arcade.createRoom(key, rules.value)
    if (!created) return
    if (isSolo.value) await arcade.startGame()
  }
  else if (!await arcade.joinRoom(key, roomCode.value, switchFrom)) return

  const enteredRoomCode = arcade.activeRoomCode
  if (enteredRoomCode) {
    emit('roomEntered', { gameKey: key, roomCode: enteredRoomCode })
  }
}

</script>

<template>
  <main class="arcade-home page-container adaptive-layout-root" :class="`game-home-${game.key}`" :inert="playingLocally || undefined">
    <GameHomeHeader
      :back-label="backLabel"
      @back="$emit('back')"
    >
      <template #actions>
        <FriendButton v-if="!account.isGuest" />
        <button v-if="!account.isGuest" type="button" data-ui-interaction="choice" @click="showStats = true"><History :size="17" />我的战绩</button>
        <button type="button" data-ui-interaction="choice" @click="showLeaderboard = true"><Trophy :size="17" />排行榜</button>
        <button type="button" data-ui-interaction="choice" aria-label="打开设置" @click="emit('settings')"><Settings :size="17" />设置</button>
      </template>
    </GameHomeHeader>

    <CurrentRoomCard :entry-game="gameKey" @resume="emit('resumeRoom')" />
    <ConfirmModal
      v-if="switchConfirmation"
      panel-class="room-switch-modal"
      :title="switchConfirmation.title"
      :description="switchConfirmation.description"
      :confirm-label="switchConfirmation.confirmLabel"
      :tone="switchConfirmation.target.abandon ? 'danger' : 'default'"
      :busy="!arcade.canEnter"
      cancel-label="留在原房间"
      @close="switchConfirmation = null"
      @confirm="confirmSwitch"
    />
    <section v-if="arcade.entryState === 'loading' || arcade.entryState === 'error'" class="surface room-entry-status" role="status">
      <p>{{ arcade.entryState === 'loading' ? '正在加载房间…' : arcade.entryError }}</p>
      <button v-if="arcade.entryState === 'error' && arcade.activeRoomCode" type="button" :disabled="!arcade.canEnter" @click="emit('resumeRoom')">返回房间 {{ arcade.activeRoomCode }}</button>
      <button type="button" @click="emit('back')">{{ backLabel }}</button>
    </section>

    <MultiplayerMatchLauncher
      v-if="!isSolo"
      :initial-action="invitedRoom ? 'join' : initialAction"
      :local-play="localPlay"
      v-model:show-watch="showWatch"
      :watch-count="canSpectate ? watchRooms.length : undefined"
      v-model="rules"
      v-model:mode="mode"
      v-model:room-code="roomCode"
      v-model:room-name="roomName"
      :game="game"
      :game-key="gameKey"
      :rooms="rooms"
      :guest="account.isGuest"
      :disabled="!canSubmit"
      :room-hint="roomHint"
      :player-room-code="playerRoomCode"
      :has-room="!!arcade.activeRoomCode"
      :unavailable="unavailable"
      @start-local="startLocal"
      @submit="requestEntry()"
    >
      <template v-if="savesComponent" #saves>
        <component
          :is="savesComponent"
          :key="account.id"
          :guest="account.isGuest"
          @resume="requestEntry"
        />
      </template>
    </MultiplayerMatchLauncher>

    <SoloChallengeLauncher
      v-if="isSolo"
      :key="gameKey"
      v-model="rules"
      :game="game"
      :guest="account.isGuest"
      :disabled="!canSubmit"
      :room-hint="roomHint"
      @start="requestEntry()"
    />

    <SpectatorBrowser
      v-if="canSpectate"
      v-show="isSolo || showWatch"
      :game-key="gameKey"
      :game-name="game.name"
      :rooms="watchRooms"
      :initial-room-code="invitedCode"
      :disabled="!arcade.canEnter"
      :guest="account.isGuest"
      @watch-player="requestEntry"
    />

    <StatsModal
      v-if="showStats && !account.isGuest"
      :game-key="game.key"
      :game-name="game.name"
      :game-mode="statsMode"
      @close="showStats = false"
    />
    <LeaderboardModal
      v-if="showLeaderboard"
      :account-id="account.id"
      :game-key="game.key"
      :game-name="game.name"
      :game-mode="statsMode"
      @close="showLeaderboard = false"
    />
  </main>
  <component
    v-if="playingLocally && localPlay"
    :is="localPlay.component"
    :key="account.id"
    :account-id="account.id"
    @close="closeLocal"
  />
</template>

<style scoped>
.room-entry-status { padding: 16px; margin-bottom: 18px; }
.arcade-home { width: min(100%, 1240px); padding-bottom: 80px; }
.arcade-home :deep(.spectator-browser) { width: 100%; }
@media (max-width: 600px) {
  .arcade-home { padding-right: 12px; padding-left: 12px; }
}
</style>
