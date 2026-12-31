<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  BriefcaseBusiness,
  Eye,
  QrCode,
  RotateCcw,
  Settings2,
  UsersRound,
} from '@lucide/vue'
import BackNavigationButton from '../components/BackNavigationButton.vue'
import RoomContentBoundary from '../components/RoomContentBoundary.vue'
import ArcadeChatPanel from '../components/ArcadeChatPanel.vue'
import GameSkinPicker from '../components/GameSkinPicker.vue'
import InviteLinkPanel from '../components/InviteLinkPanel.vue'
import GameRuleSettings from '../components/GameRuleSettings.vue'
import HostTransferNotice from '../components/HostTransferNotice.vue'
import MatchRequestPanel from '../components/MatchRequestPanel.vue'
import RoomExitButton from '../components/RoomExitButton.vue'
import RoomDissolveButton from '../components/RoomDissolveButton.vue'
import { roomArtwork } from '../roomArtwork'
import RoomLobbyHeader from '../components/RoomLobbyHeader.vue'
import RoomLobbyStart from '../components/RoomLobbyStart.vue'
import RoomRuleBar from '../components/RoomRuleBar.vue'
import RoomPageHeader from '../components/RoomPageHeader.vue'
import RoomRecordActions from '../components/RoomRecordActions.vue'
import RoomInviteModal from '../components/RoomInviteModal.vue'
import AvatarImage from '../components/AvatarImage.vue'
import RoomPlayerRoster from '../components/RoomPlayerRoster.vue'
import BaseModal from '../components/ui/BaseModal.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIconButton from '../components/ui/UiIconButton.vue'
import { useArcadeStore } from '../stores/arcade'
import type { ArcadeSnapshot } from '../types/arcade'
import { withDefaultGameRules } from '../gameRules'
import { GAME_CATALOG, isSoloGameKey } from '../gameCatalog'
import PersistentGame from '../components/PersistentGame.vue'
import FriendButton from '../components/friends/FriendButton.vue'
import {
  gameSkinCssVariables,
  gameSkinKind,
  rememberGameSkin,
  storedGameSkin,
  type GameSkinId,
} from '../gameSkins'
import { gameRegistration } from '../game-platform/registry'
import { roomExitPolicy } from '../game-platform/presentation/roomExit'

const props = withDefaults(defineProps<{
  snapshot: ArcadeSnapshot
  backLabel?: string
}>(), { backLabel: '返回游戏入口' })
const emit = defineEmits<{ settings: []; back: [] }>()
const arcade = useArcadeStore()
const registration = computed(() => gameRegistration(props.snapshot.gameKey))
const roomShell = computed(() => registration.value?.presentation.roomShell ?? {})
const gameView = computed(() => registration.value?.presentation.component ?? null)
const roomLayout = computed(() => registration.value?.presentation.roomLayout ?? null)
const moduleHeaderDetails = computed(() => roomShell.value.headerDetailsComponent ?? null)
const moduleHeaderActions = computed(() => roomShell.value.headerActionsComponent ?? null)
const moduleRuleActions = computed(() => roomShell.value.ruleActionsComponent ?? null)
const moduleLobby = computed(() => roomShell.value.lobbyComponent ?? null)
const moduleWaitingMessage = computed(() => (
  roomShell.value.waitingMessage?.(props.snapshot) ?? null
))
const ruleEditor = ref<Record<string, unknown> | null>(null)
const showQr = ref(false)
const persistentGames = GAME_CATALOG.filter(game => game.launchMode === 'persistent')
const activeGame = ref('')
const sharedChat = ref<{ openChat: () => Promise<void> } | null>(null)
const activeGameSkin = ref<GameSkinId>(storedGameSkin())
const isSpectating = computed(() => props.snapshot.viewer?.mode === 'spectator')
const perspectivePlayer = computed(() => props.snapshot.players.find(
  (player) => player.id === props.snapshot.self.id,
) ?? null)
const roomSpectators = computed(() => props.snapshot.spectators ?? [])
const viewerIsGuest = computed(() => (
  props.snapshot.viewer?.isGuest ?? props.snapshot.self.isGuest
))
const missingPlayers = computed(
  () => Math.max(0, (props.snapshot.minimumPlayers ?? props.snapshot.requiredPlayers) - props.snapshot.players.length),
)
const availableSeats = computed(
  () => Math.max(0, props.snapshot.requiredPlayers - props.snapshot.players.length),
)
const canAddAiPlayer = computed(() => (
  props.snapshot.actions.canAddAiPlayer === true
  && availableSeats.value > 0
))
const inviteUrl = computed(() => {
  const url = new URL(window.location.href)
  url.pathname = `/games/${props.snapshot.gameKey}/rooms/${props.snapshot.roomCode}`
  url.search = ''
  url.hash = ''
  return url.toString()
})
const selfRematchReady = computed(() =>
  props.snapshot.rematchReadyPlayerIds.includes(props.snapshot.self.id),
)
const isSolo = computed(() => isSoloGameKey(props.snapshot.gameKey))
const isLobby = computed(() => props.snapshot.phase === 'lobby' && !isSolo.value)
const activeGameSkinKind = computed(() => gameSkinKind(props.snapshot.gameKey))
const activeGameSkinStyle = computed(() => (
  activeGameSkinKind.value ? gameSkinCssVariables(activeGameSkin.value) : undefined
))
const roomHeaderEyebrow = computed(() => {
  if (isLobby.value) {
    const { gameName, minimumPlayers, requiredPlayers } = props.snapshot
    const size = minimumPlayers && minimumPlayers !== requiredPlayers
      ? `${minimumPlayers}–${requiredPlayers}` : requiredPlayers
    return `${gameName} · ${size} 人`
  }
  const suffix = roomShell.value.headerEyebrowSuffix?.(props.snapshot)
    ?? (isSolo.value ? ' · 单人挑战' : '')
  return `${props.snapshot.gameName}${suffix}`
})
const roomHeaderTitle = computed(() => {
  const moduleTitle = roomShell.value.headerTitle?.(props.snapshot)
  if (moduleTitle) return moduleTitle
  if (isSolo.value) return props.snapshot.gameName
  return props.snapshot.roomName || `房间 ${props.snapshot.roomCode}`
})
const roomStatsMode = computed(() => roomShell.value.statsMode?.(props.snapshot))

watch(
  () => [props.snapshot.phase, props.snapshot.gameKey] as const,
  async ([phase], previous) => {
    if (phase !== 'lobby' || isSolo.value) showQr.value = false
    if (previous?.[0] === 'lobby' && phase !== 'lobby') {
      await nextTick()
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    }
  },
)
const exitPolicy = computed(() => roomExitPolicy({
  gameKey: props.snapshot.gameKey,
  mode: isSpectating.value ? 'spectator' : 'player',
  isActive: props.snapshot.actions.canAct,
  isSolo: isSolo.value,
}))
const exitTarget = computed(() => ({
  room_code: props.snapshot.roomCode,
  game_id: props.snapshot.gameId,
  player_id: isSpectating.value ? undefined : props.snapshot.self.id,
  spectator_id: isSpectating.value ? props.snapshot.viewer?.id : undefined,
  round_number: props.snapshot.roundNumber,
}))

watch(() => props.snapshot.gameId, () => {
  ruleEditor.value = null
  showQr.value = false
})

function openRuleEditor() {
  ruleEditor.value = withDefaultGameRules(
    props.snapshot.gameKey,
    props.snapshot.options,
  )
}

async function saveRules() {
  if (!ruleEditor.value) return
  if (await arcade.updateRules(ruleEditor.value)) ruleEditor.value = null
}

function selectGameSkin(skin: GameSkinId) {
  activeGameSkin.value = skin
  rememberGameSkin(skin)
}

function addAiPlayer(difficulty: string) {
  void arcade.action('add_ai', { difficulty })
}

function openSharedChat() {
  void sharedChat.value?.openChat()
}

</script>

<template>
  <main
    class="arcade-room page-container adaptive-layout-root"
    :class="{
      'arcade-room--wide': roomLayout === 'wide',
      'arcade-room--immersive': roomLayout === 'immersive',
      'arcade-room--lobby': isLobby,
      'arcade-room--active': snapshot.phase !== 'lobby',
      'arcade-room--board-game': registration?.presentation.skinKind === 'board',
      'arcade-room--spectating': isSpectating,
    }"
    :data-game-skin="activeGameSkinKind ? activeGameSkin : undefined"
    :style="activeGameSkinStyle"
  >
    <component
      :is="isLobby ? RoomLobbyHeader : RoomPageHeader"
      v-bind="isLobby ? { artwork: roomArtwork(snapshot.gameKey) } : {}"
      :eyebrow="roomHeaderEyebrow"
      :title="roomHeaderTitle"
    >
      <template #navigation>
        <BackNavigationButton :label="`${backLabel}（${isSpectating ? '结束观战' : '保留座位'}）`" @click="emit('back')" />
      </template>
      <template v-if="!isLobby && moduleHeaderDetails" #details>
        <component :is="moduleHeaderDetails" :snapshot="snapshot" />
      </template>
      <template #tools>
        <template v-if="!viewerIsGuest">
          <UiIconButton
            v-for="game in persistentGames" :key="game.key" compact
            :aria-label="'打开' + game.name" :title="game.name" @click="activeGame = game.key"
          >
            <BriefcaseBusiness :size="18" />
          </UiIconButton>
          <FriendButton compact />
        </template>
        <component v-if="moduleHeaderActions" :is="moduleHeaderActions" :snapshot="snapshot" />
      </template>
      <template #invite>
        <InviteLinkPanel
          :url="inviteUrl"
          :share-title="`加入${snapshot.gameName}“${roomHeaderTitle}”`"
          :share-text="`点击链接加入${roomHeaderTitle}，房间码 ${snapshot.roomCode}`"
        >
          <button
            type="button"
            class="room-code-share"
            aria-label="显示加入二维码"
            :aria-description="`房间码 ${snapshot.roomCode}`"
            @click="showQr = true"
          >
            <QrCode :size="18" /> <span>{{ snapshot.roomCode }}</span>
          </button>
        </InviteLinkPanel>
      </template>
      <template #actions>
        <RoomRecordActions
          v-if="!isSpectating"
          :account-id="snapshot.self.accountId"
          :game-key="snapshot.gameKey"
          :game-name="snapshot.gameName"
          :game-mode="roomStatsMode"
          :guest="viewerIsGuest"
        />
        <component
          :is="isLobby ? UiButton : UiIconButton"
          aria-label="打开设置"
          @click="emit('settings')"
        >
          <Settings2 :size="20" />
          <span v-if="isLobby">设置</span>
        </component>
        <RoomExitButton
          :appearance="isLobby ? 'button' : 'icon'"
          :busy="arcade.busy || !arcade.connected"
          :target="exitTarget"
          :policy="exitPolicy"
          @leave="arcade.leaveRoom"
          @detach="emit('back')"
          @abandon="arcade.abandonRoom"
        />
        <RoomDissolveButton
          v-if="snapshot.actions.canDissolve"
          :busy="arcade.busy"
          @confirm="arcade.dissolveRoom"
        />
      </template>
    </component>

    <RoomContentBoundary :room-key="`${snapshot.roomCode}:${snapshot.self.id}:${snapshot.gameId}`">
    <HostTransferNotice :transfer-at="snapshot.hostTransferAt" />

    <section v-if="isSpectating" class="surface spectator-mode-banner" role="status">
      <Eye :size="20" />
      <span><strong>正在以 {{ perspectivePlayer?.name ?? '目标玩家' }} 的第一人称视角观战</strong><small>本局视角已固定；你只能查看，不能出牌、投票、聊天或参与房间操作。</small></span>
    </section>

    <section
      v-if="!isLobby && snapshot.statsEligible === false"
      class="surface guest-match-notice"
      role="status"
    >
      <strong>休闲局 · 本局不计战绩</strong>
      <span>{{ roomShell.casualNotice ?? '本局阵容包含游客，所有玩家的场次、胜负、历史和排行榜成绩均不会记录。' }}</span>
    </section>

    <RoomLobbyStart
      v-if="isLobby"
      :snapshot="snapshot"
      :message="moduleWaitingMessage"
      :missing-players="missingPlayers"
      :ready="perspectivePlayer?.ready"
      :disabled="arcade.busy || !arcade.connected"
      @start="arcade.startGame"
      @ready="arcade.setReady"
    />

    <RoomPlayerRoster
      v-if="!isSolo"
      :players="snapshot.players"
      :waiting="isLobby"
      :missing-players="missingPlayers"
      :self-id="snapshot.self.id"
      :perspective-player-id="isSpectating ? snapshot.self.id : null"
      :can-kick-players="snapshot.actions.canKickPlayers"
      :can-add-ai-player="canAddAiPlayer"
      :available-seats="availableSeats"
      :ai="snapshot.ai"
      :busy="arcade.busy"
      @invite="showQr = true"
      @kick="arcade.kickPlayer"
      @add-ai="addAiPlayer"
    >
      <template v-if="isLobby && moduleHeaderDetails" #details>
        <component :is="moduleHeaderDetails" :snapshot="snapshot" />
      </template>
    </RoomPlayerRoster>

    <section v-if="(!isSolo && snapshot.phase !== 'lobby') || roomSpectators.length" class="surface arcade-spectator-strip" aria-label="房间观众">
      <header><span><Eye :size="17" /><strong>观战席</strong></span><b>{{ roomSpectators.length }} 人</b></header>
      <div v-if="roomSpectators.length">
        <article v-for="spectator in roomSpectators" :key="spectator.id">
          <AvatarImage
            class="arcade-spectator-avatar"
            :src="spectator.avatarUrl"
            :name="spectator.name"
          />
          <span><strong>{{ spectator.name }}{{ spectator.id === snapshot.viewer?.id ? '（你）' : '' }}</strong><small>正在观看 {{ spectator.targetPlayerName }}</small></span>
        </article>
      </div>
      <p v-else>暂无观众</p>
    </section>

    <RoomRuleBar v-if="!isSolo" :snapshot="snapshot" :casual-notice="roomShell.casualNotice" @edit="openRuleEditor">
      <component
        v-if="moduleRuleActions"
        :is="moduleRuleActions"
        :snapshot="snapshot"
        placement="rule"
      />
    </RoomRuleBar>

    <GameSkinPicker
      v-if="snapshot.phase === 'lobby' && activeGameSkinKind"
      :model-value="activeGameSkin"
      :kind="activeGameSkinKind"
      @update:model-value="selectGameSkin"
    />

    <component
      v-if="snapshot.phase === 'lobby' && moduleLobby"
      :is="moduleLobby"
      :snapshot="snapshot"
    />

    <section v-if="isSolo && snapshot.phase === 'lobby'" class="surface arcade-waiting">
      <UsersRound :size="48" />
      <h2>{{ snapshot.gameName }}</h2>
      <p v-if="moduleWaitingMessage">{{ moduleWaitingMessage }}</p>
      <UiButton
        v-if="snapshot.actions.canStart"
        variant="primary"
        :disabled="arcade.busy || !arcade.connected"
        @click="arcade.startGame"
      >
        开始{{ snapshot.gameName }}
      </UiButton>
    </section>

    <section v-if="snapshot.phase !== 'lobby'" class="arcade-game-stage">
      <div v-if="snapshot.phase === 'finished' && !isSolo && !roomShell.handlesResult" class="surface result-banner">
        <small>{{ roomShell.finishedLabel ?? '本局结束' }}</small>
        <h2>{{ snapshot.winReason }}</h2>
        <p v-if="!roomShell.casualNotice">
          {{ isSpectating
            ? `${perspectivePlayer?.name ?? '被观战玩家'}${snapshot.winnerPlayerIds.includes(snapshot.self.id) ? '赢了' : '未获胜'}`
            : snapshot.winnerPlayerIds.includes(snapshot.self.id) ? '你赢了' : '再接再厉' }}
          · {{ snapshot.statsEligible === false ? '休闲局不计战绩' : '战绩已保存' }}
        </p>
        <p class="rematch-progress">
          {{ snapshot.rematchReadyPlayerIds.length }} / {{ snapshot.players.length }} 人已准备
        </p>
        <UiButton
          v-if="snapshot.actions.canRestart || selfRematchReady"
          variant="primary"
          :disabled="selfRematchReady"
          @click="arcade.restartGame"
        >
          <RotateCcw :size="18" />
          {{ selfRematchReady ? '等待其他玩家' : roomShell.rematchLabel ?? '准备再来一局' }}
        </UiButton>
      </div>

      <component
        v-if="gameView"
        :is="gameView"
        :snapshot="snapshot"
        @open-chat="openSharedChat"
      />

      <MatchRequestPanel
        v-if="!isSpectating && (snapshot.actions.canRequestUndo || snapshot.actions.canRequestDraw || snapshot.actions.canRequestEndTable || snapshot.request)"
        :request="snapshot.request"
        :can-request-undo="snapshot.actions.canRequestUndo"
        :can-request-draw="snapshot.actions.canRequestDraw"
        :can-request-end-table="snapshot.actions.canRequestEndTable"
        :busy="arcade.busy"
        @request="arcade.requestGameAction"
        @resolve="arcade.resolveGameRequest"
      />
    </section>

    <ArcadeChatPanel
      v-if="!isSolo"
      ref="sharedChat"
      :messages="snapshot.chat.messages"
      :max-length="snapshot.chat.maxLength"
      :self-id="snapshot.viewer?.id ?? snapshot.self.id"
      :busy="arcade.busy"
      :read-only="isSpectating"
      :send="arcade.sendChat"
    />

    </RoomContentBoundary>

    <RoomInviteModal
      v-if="showQr && snapshot.phase === 'lobby' && !isSolo"
      :url="inviteUrl"
      :room-code="snapshot.roomCode"
      :title="`扫描加入${snapshot.gameName}房间`"
      description="用手机扫描二维码，或输入房间码加入"
      @close="showQr = false"
    />

    <BaseModal
      v-if="ruleEditor"
      aria-label="房间规则"
      panel-class="rule-editor-modal"
      close-label="关闭规则设置"
      mobile-sheet
      inline
      @close="ruleEditor = null"
    >
        <span class="modal-icon"><Settings2 :size="25" /></span>
        <h2>房间规则</h2>
        <p>{{ snapshot.phase === 'finished' ? '保存后所有玩家会返回等待阶段，新规则从下一局生效。' : '保存后会同步给房间中的所有玩家，开局后不可修改。' }}</p>
        <GameRuleSettings v-model="ruleEditor" :game-key="snapshot.gameKey" :guest-mode="viewerIsGuest" />
        <UiButton variant="primary" block :disabled="arcade.busy" @click="saveRules">保存规则</UiButton>
    </BaseModal>
    <PersistentGame v-if="activeGame" :game-key="activeGame" @exit="activeGame = ''" />
  </main>
</template>

<style scoped>
.arcade-room { padding-bottom: 70px; }
.guest-match-notice { margin: 0 0 18px; padding: 12px 15px; border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); background: color-mix(in srgb, var(--accent) 7%, var(--surface)); }
.guest-match-notice strong,.guest-match-notice span { display: block; }.guest-match-notice strong { color: var(--accent); font-size: 13px; }.guest-match-notice span { margin-top: 4px; color: var(--muted); font-size: 11px; line-height: 1.55; }
.spectator-mode-banner { display: flex; align-items: center; gap: 11px; margin: 0 0 18px; padding: 12px 15px; border-color: color-mix(in srgb, #68c8df 38%, var(--line)); background: color-mix(in srgb, #68c8df 7%, var(--surface)); }
.spectator-mode-banner > svg { flex: 0 0 auto; color: var(--info-ink, #83d4e7); }.spectator-mode-banner span { min-width: 0; display: grid; gap: 3px; }.spectator-mode-banner strong { color: var(--info-ink, #9dddeb); font-size: 13px; }.spectator-mode-banner small { color: var(--muted); line-height: 1.45; }
.arcade-spectator-strip { display: grid; gap: 10px; margin: -10px 0 24px; padding: 12px 14px; border-style: dashed; }
.arcade-spectator-strip > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.arcade-spectator-strip > header span { display: inline-flex; align-items: center; gap: 7px; color: var(--info-ink, #83d4e7); }.arcade-spectator-strip > header b { color: var(--muted); font-size: 10px; }
.arcade-spectator-strip > div { display: flex; flex-wrap: wrap; gap: 8px; }.arcade-spectator-strip article { min-width: min(100%, 190px); display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: var(--radius-control); padding: 8px 10px; background: var(--control-surface), var(--surface-inset); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--panel-highlight) 28%, transparent); }.arcade-spectator-strip article > span:last-child { min-width: 0; display: grid; gap: 1px; }.arcade-spectator-strip article strong,.arcade-spectator-strip article small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.arcade-spectator-strip article small { color: var(--muted); font-size: 9px; }.arcade-spectator-strip > p { margin: 0; color: var(--muted); font-size: 10px; }
.arcade-spectator-avatar { flex: 0 0 auto; width: 30px; aspect-ratio: 1; display: grid; place-items: center; overflow: hidden; border-radius: 4px; color: var(--info-ink, #83d4e7); background: color-mix(in srgb, #68c8df 12%, var(--surface-elevated)); font-size: 11px; font-weight: 900; }.arcade-spectator-avatar img { width: 100%; height: 100%; object-fit: cover; }
.game-skin-card + .arcade-waiting,
.role-skin-loadout + .arcade-waiting { margin-top: 18px; }
.arcade-waiting { position:relative; min-height: min(390px, 48dvh); display: grid; place-items: center; align-content: center; gap: 12px; overflow:hidden; padding: 30px 18px; border-color:color-mix(in srgb,var(--accent) 26%,var(--line)); text-align: center; }
.arcade-waiting::before,.arcade-waiting::after { position:absolute; width:230px; aspect-ratio:1; border:1px solid var(--instrument-line); border-radius:50%; content:''; }.arcade-waiting::after { width:150px; border-color:var(--instrument-bright); border-style:dashed; }
.arcade-waiting > * { position:relative; z-index:1; }
.arcade-waiting > svg { color: var(--accent); filter:drop-shadow(0 0 12px color-mix(in srgb,var(--accent) 38%,transparent)); }
.arcade-waiting h2, .arcade-waiting p { margin: 0; }
.arcade-waiting p { color: var(--muted); }
.arcade-game-stage { display: grid; gap: 22px; }
.arcade-room--active.arcade-room--immersive { display: flex; flex-direction: column; }
.arcade-room--active.arcade-room--immersive :deep(.room-page-header) { order: 1; min-height: 60px; margin: 8px 0 10px; padding: 8px 11px; }
.arcade-room--active.arcade-room--immersive :deep(.room-page-copy > small) { font-size: 8px; }
.arcade-room--active.arcade-room--immersive :deep(.room-page-title-row) { margin-top: 2px; }
.arcade-room--active.arcade-room--immersive :deep(.room-page-title-row h1) { font-size: clamp(20px, 2.5vw, 27px); }
.arcade-room--active.arcade-room--immersive > .arcade-game-stage { order: 2; gap: 14px; }
.arcade-room--active.arcade-room--immersive :deep(.host-transfer-notice),
.arcade-room--active.arcade-room--immersive > .guest-match-notice,
.arcade-room--active.arcade-room--immersive > .spectator-mode-banner { order: 3; margin-top: 18px; }
.arcade-room--active.arcade-room--immersive > .arcade-player-strip { order: 4; }
.arcade-room--active.arcade-room--immersive > .arcade-spectator-strip { order: 5; }
.arcade-room--active.arcade-room--immersive > .room-rule-bar { order: 6; }
.arcade-room--active.arcade-room--immersive > :deep(.arcade-chat-dock),
.arcade-room--active.arcade-room--immersive > :deep(.arcade-chat-panel) { order: 7; }
.result-banner { padding: 18px; text-align: center; }
.result-banner small { color: var(--accent); }
.result-banner h2 { margin: 5px 0; }
.result-banner p { color: var(--muted); }
.result-banner .rematch-progress { margin-bottom: 0; font-size: 11px; }
.result-banner .ui-button--primary { margin: 12px auto 0; }
:global(.modal-card.rule-editor-modal) { width: min(94vw, 620px); max-height: min(88vh, 820px); overflow-y: auto; }
:global(.modal-card.rule-editor-modal) > p { margin: -4px 0 20px; color: var(--muted); }
:global(.modal-card.rule-editor-modal) > .ui-button--block { margin-top: 22px; }
@media (max-width: 620px), (orientation: landscape) and (max-height: 600px) and (max-width: 980px) {
  .arcade-room--active { display: flex; flex-direction: column; }
  .arcade-room--active :deep(.room-page-header) { order: 1; }
  .arcade-room--active :deep(.host-transfer-notice),
  .arcade-room--active > .guest-match-notice,
  .arcade-room--active > .spectator-mode-banner { order: 2; }
  .arcade-room--active > .arcade-game-stage { order: 3; }
  .arcade-room--active > .arcade-player-strip { order: 4; margin-top: 18px; }
  .arcade-room--active > .arcade-spectator-strip { order: 5; margin-top: -8px; }
  .arcade-room--active > .room-rule-bar { order: 6; }
  .arcade-room--active > :deep(.arcade-chat-dock),
  .arcade-room--active > :deep(.arcade-chat-panel) { order: 7; }
  .arcade-room--active.arcade-room--board-game :deep(.room-page-header) { margin-bottom: 12px; }
  .arcade-room--active.arcade-room--board-game :deep(.room-page-copy > small) { font-size: 9px; letter-spacing: .08em; }
  .arcade-room--active.arcade-room--board-game :deep(.room-page-title-row h1) { font-size: 23px; }
  .arcade-room--active.arcade-room--board-game :deep(.room-page-actions) { overflow-x: auto; flex-wrap: nowrap; padding-bottom: 2px; }
  .arcade-waiting { min-height: 0; padding: 25px 14px; }
  .arcade-waiting > svg { width: 38px; height: 38px; }
  .arcade-waiting h2 { font-size: 20px; }
}
@media (orientation: landscape) and (min-width: 621px) and (max-width: 980px) and (max-height: 600px) {
  .arcade-room--active.arcade-room--board-game :deep(.room-page-header) { grid-template-columns: auto minmax(0, 1fr) auto; }
  .arcade-room--active.arcade-room--board-game :deep(.room-page-actions) { grid-column: auto; width: auto; justify-content: flex-end; }
  .arcade-room--active.arcade-room--board-game > .arcade-game-stage { order: 2; }
  .arcade-room--active.arcade-room--board-game > .guest-match-notice { order: 3; margin-top: 18px; }
}
@media (min-width: 860px) {
  .arcade-room.arcade-room--wide { width: min(100%, 1080px); }
  .arcade-room.arcade-room--immersive { width: min(100%, 1680px); }
}

.arcade-room.arcade-room--lobby {
  --lobby-inset: clamp(16px, 3vw, 36px);
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.22fr);
  grid-template-areas: "nav nav" "identity players" "start players" "rules players";
  align-content: start;
  gap: 16px;
  width: min(100%, 1160px);
}
.arcade-room--lobby > * { min-width: 0; }
.arcade-room--lobby > :not(.lobby-header, .room-start, .lobby-roster, .lobby-rules) { grid-column: 1 / -1; }
.arcade-room--lobby > .room-start { grid-area: start; }
.arcade-room--lobby > .room-rule-bar { grid-area: rules; }
.arcade-room--lobby > .room-start, .arcade-room--lobby > .room-rule-bar, .arcade-room--lobby > .lobby-roster {
  position: relative;
}
.room-code-share {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 16px;
  border: 1px solid #ffffff55;
  border-radius: 22px;
  color: white;
  background: #14213a70;
  backdrop-filter: blur(14px);
  cursor: pointer;
  font: 650 16px ui-monospace, monospace;
  letter-spacing: .08em;
}
@media (min-width: 850px) {
  .arcade-room--lobby > .room-start, .arcade-room--lobby > .room-rule-bar {
    margin-left: var(--lobby-inset);
    align-self: center;
    background: transparent;
    border-top: 1px solid var(--line-strong);
    border-radius: 0;
    padding: 18px 0 0;
  }
  .arcade-room--lobby > .room-rule-bar { align-self: start; padding-bottom: 24px; }
  .arcade-room--lobby > .room-start { align-self: end; }
}
@media (max-width: 849px) {
  .arcade-room.arcade-room--lobby {
    --lobby-inset: 12px;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "nav" "identity" "players" "start" "rules";
    gap: 10px;
  }
  .room-code-share { font-size: 14px; padding: 0 10px; }
}
@media (max-width: 430px) {
  .arcade-room.arcade-room--lobby {
    padding-top: calc(10px + env(safe-area-inset-top));
    padding-left: calc(10px + env(safe-area-inset-left));
    padding-right: calc(10px + env(safe-area-inset-right));
  }
}
</style>
