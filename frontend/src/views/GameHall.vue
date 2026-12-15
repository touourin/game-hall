<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BarChart3, ChevronDown, Gamepad2, LogOut, RefreshCw, Search, Settings,
} from '@lucide/vue'
import type { AccountProfile } from '../account'
import { GAME_CATALOG } from '../gameCatalog'
import type { GameCategoryId } from '../gameCategories'
import type { ArcadeLobbyRoom, GameCatalogItem } from '../types/arcade'
import { useArcadeStore } from '../stores/arcade'
import { useHallMotion } from '../composables/useHallMotion'
import AvatarImage from '../components/AvatarImage.vue'
import FriendButton from '../components/friends/FriendButton.vue'
import GameCategoryBrowser from '../components/GameCategoryBrowser.vue'
import GameCardArtwork from '../components/GameCardArtwork.vue'
import CurrentRoomCard from '../components/CurrentRoomCard.vue'
import LobbyRoomPanel from '../components/LobbyRoomPanel.vue'
import ThemeSwitch from '../components/ThemeSwitch.vue'
import StatsModal from '../components/StatsModal.vue'
import BaseModal from '../components/ui/BaseModal.vue'
import GameFinder from '../components/hall/GameFinder.vue'
import HallSpotlight from '../components/hall/HallSpotlight.vue'

defineProps<{ account: AccountProfile }>()
const emit = defineEmits<{
  logout: []
  settings: []
  select: [game: GameCatalogItem]
  openRoom: [payload: { gameKey: ArcadeLobbyRoom['gameKey']; roomCode: string }]
  resumeRoom: []
}>()

const arcade = useArcadeStore()
const categoryId = defineModel<GameCategoryId | null>('categoryId', { default: null })
const dialog = ref<'account' | 'stats' | 'finder' | 'multiplayer' | null>(null)
const { playing, toggle } = useHallMotion()
// Keep four shortcuts in reach even when there are no public rooms.
const shortcuts = ['gomoku', 'go', 'doudizhu', 'minesweeper']
const picks = [
  ...GAME_CATALOG.filter(game => shortcuts.includes(game.key)),
  ...GAME_CATALOG.filter(game => !shortcuts.includes(game.key)),
]
const offset = ref(0)
const quickGames = computed(() => Array.from({ length: Math.min(4, picks.length) }, (_, i) => picks[(offset.value + i) % picks.length]))
const roomsSection = ref<HTMLElement | null>(null)
const availableKeys = new Set(GAME_CATALOG.map(game => game.key))
const publicRooms = computed(() => arcade.availableRooms
  .filter(room => !room.cleanupAvailable && availableKeys.has(room.gameKey))
  .sort((a, b) => Number((b.phase ?? 'lobby') === 'lobby') - Number((a.phase ?? 'lobby') === 'lobby')
    || b.playerCount - a.playerCount))
const roomCountByGame = computed(() => {
  const counts: Record<string, number> = {}
  for (const { gameKey } of publicRooms.value) counts[gameKey] = (counts[gameKey] ?? 0) + 1
  return counts
})

function home() {
  if (categoryId.value) categoryId.value = null
  else window.scrollTo({ top: 0, behavior: playing.value ? 'smooth' : 'instant' })
}

function showRooms() {
  roomsSection.value?.scrollIntoView({ block: 'start', behavior: playing.value ? 'smooth' : 'instant' })
}

function openRoom({ gameKey, roomCode }: ArcadeLobbyRoom) {
  emit('openRoom', { gameKey, roomCode })
}

function selectGame(game: GameCatalogItem) {
  dialog.value = null
  emit('select', game)
}
</script>

<template>
  <main class="game-hall" :class="{ 'motion-off': !playing }">
    <header class="hall-topbar">
      <button type="button" class="brand" aria-label="查看游戏分类" @click="home">
        <Gamepad2 :size="30" :stroke-width="2.2" />竞技大厅
      </button>
      <nav aria-label="大厅导航">
        <button type="button" :aria-current="!categoryId ? 'page' : undefined" @click="home">首页</button>
        <button type="button" :aria-current="categoryId ? 'page' : undefined" @click="dialog = 'finder'">游戏库</button>
        <button type="button" @click="showRooms">房间</button>
        <button v-if="!account.isGuest" type="button" @click="dialog = 'stats'">战绩</button>
      </nav>
      <div class="hall-tools">
        <ThemeSwitch compact />
        <FriendButton v-if="!account.isGuest" compact />
        <button type="button" aria-label="查找游戏" title="查找游戏" @click="dialog = 'finder'">
          <Search :size="21" />
        </button>
        <button type="button" class="profile" aria-label="个人中心" aria-haspopup="dialog" @click="dialog = 'account'">
          <AvatarImage class="player-avatar" :src="account.avatarUrl" :name="account.playerName" />
          <span>{{ account.playerName }}</span><ChevronDown :size="14" />
        </button>
      </div>
    </header>
    <div class="hall-content">
      <CurrentRoomCard @resume="emit('resumeRoom')" />
      <HallSpotlight v-if="!categoryId" :playing="playing && !dialog" @toggle="toggle" @select="selectGame" />
      <section id="game-categories" aria-label="游戏分类">
        <GameCategoryBrowser
          v-model:category-id="categoryId" :games="GAME_CATALOG"
          :room-counts="roomCountByGame"
          @select="selectGame" @browse="dialog = 'finder'"
        />
      </section>
      <div ref="roomsSection">
        <LobbyRoomPanel
          :rooms="publicRooms" :connected="arcade.connected" @open="openRoom"
          @browse="dialog = 'multiplayer'"
        />
      </div>
      <section v-if="!categoryId" class="quick" aria-label="快速开玩">
        <header class="hall-section-header">
          <h2>快速开玩</h2>
          <button v-if="picks.length > 4" type="button" @click="offset = (offset + 4) % picks.length">
            <RefreshCw :size="14" />换一批
          </button>
        </header>
        <div class="shortcuts" aria-live="polite">
          <button
            v-for="game in quickGames" :key="game.key" type="button" data-ui-interaction="lift"
            @click="selectGame(game)"
          >
            <GameCardArtwork compact :game-key="game.key" />
            <span>{{ game.name }}<small>{{ game.players }}</small></span>
          </button>
        </div>
      </section>
    </div>

    <BaseModal v-if="dialog === 'account'" title="个人中心" close-label="关闭个人中心" @close="dialog = null">
      <div class="account-identity">
        <AvatarImage class="player-avatar" :src="account.avatarUrl" :name="account.playerName" />
        <strong>{{ account.playerName }}</strong>
        <small>{{ account.isGuest ? '游客席位 · 对局不计战绩' : `玩家账号 · ${account.username}` }}</small>
      </div>
      <ThemeSwitch />
      <div class="account-bar-actions">
        <button v-if="!account.isGuest" type="button" aria-label="查看全部战绩" @click="dialog = 'stats'">
          <BarChart3 :size="18" />全部战绩
        </button>
        <button type="button" aria-label="打开设置" @click="dialog = null; emit('settings')">
          <Settings :size="18" />设置
        </button>
        <button type="button" @click="dialog = null; emit('logout')">
          <LogOut :size="18" />{{ account.isGuest ? '退出游客模式' : '退出登录' }}
        </button>
      </div>
    </BaseModal>
    <GameFinder
      v-if="dialog === 'finder' || dialog === 'multiplayer'" :multiplayer="dialog === 'multiplayer'"
      @close="dialog = null" @select="selectGame"
    />
    <StatsModal v-if="dialog === 'stats' && !account.isGuest" @close="dialog = null" />
  </main>
</template>

<style scoped>
.game-hall {
  --hall-gutter: clamp(24px, 4.4vw, 68px);
  width: min(100%, 1440px);
  margin: 0 auto;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) calc(40px + env(safe-area-inset-bottom)) env(safe-area-inset-left);
}
.hall-topbar, .hall-tools, nav, button { display: flex; align-items: center; }
.hall-topbar { position: relative; height: clamp(76px, 6.25vw, 94px); padding-inline: var(--hall-gutter); }
button {
  gap: 8px;
  min-height: 44px;
  padding: 0;
  justify-content: center;
  border: 0;
  background: none;
  color: var(--text-soft);
  font-size: 15px;
  cursor: pointer;
}
button:hover { color: var(--text); }
.brand { color: var(--text); font-size: 23px; font-weight: 680; letter-spacing: -.025em; white-space: nowrap; }
nav { position: absolute; left: 50%; transform: translateX(-50%); gap: 5px; }
nav button { color: var(--muted); font-weight: 500; padding-inline: 21px; border-radius: 44px; }
nav button[aria-current] { color: var(--text); background: var(--nav-active); }
.hall-tools { margin-left: auto; gap: 5px; }
.hall-tools button { min-width: 44px; }
.profile { margin-left: 8px; }
.profile > span:nth-child(2) { max-width: 7em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.profile > svg { color: var(--muted); }
.player-avatar {
  width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--line);
  background: var(--surface-raised); color: var(--text);
}
.hall-content { padding-inline: var(--hall-gutter); }
.hall-content :deep(.hall-section-header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: clamp(18px, 1.7vw, 26px);
  margin-bottom: 10px;
}
.hall-content :deep(.hall-section-header h2) {
  display: flex; align-items: center; gap: 9px; margin: 0;
  font-size: clamp(21px, 1.7vw, 24px); font-weight: 660; letter-spacing: -.02em;
}
.hall-content :deep(.hall-section-header button) {
  display: flex; align-items: center; min-height: 44px; gap: 5px;
  background: none; border: none; color: var(--muted);
  font-size: 14px; padding: 0; cursor: pointer;
}
.hall-content :deep(.hall-section-header button:hover) { color: var(--text); }
.shortcuts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; }
.shortcuts button {
  justify-content: flex-start;
  text-align: left;
  gap: 15px;
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
}
.shortcuts button:hover { filter: brightness(1.2); }
.shortcuts small { display: block; color: var(--muted); margin-top: 4px; font-weight: 400; }
@media (max-width: 840px) {
  .shortcuts { gap: 8px; }
  .shortcuts button {
    background: none;
    border: 0;
    flex-direction: column;
    text-align: center;
    padding: 0;
    font-size: 13px;
    overflow-wrap: anywhere;
    gap: 7px;
  }
  .shortcuts small { display: none; }
  .shortcuts :deep(.game-card-art) { width: min(16vw, 76px); min-height: min(16vw, 76px); flex-basis: auto; aspect-ratio: 1; }
}
.account-identity, .account-bar-actions { display: grid; gap: 10px; margin-top: 22px; }
.account-identity { justify-items: center; overflow-wrap: anywhere; }
.account-identity .player-avatar { width: 64px; height: 64px; }
.account-identity small { color: var(--muted); }
.account-bar-actions button { border-radius: 10px; background: var(--surface-soft); }
.account-bar-actions button:last-child { color: var(--red); }
.motion-off :deep(button:hover), .motion-off :deep(button:hover img) { transform: none; }
.motion-off :deep(button), .motion-off :deep(img) { transition: none; }
@media (max-width: 1150px) {
  .profile { margin-left: 0; }
  .profile > span:nth-child(2), .profile > svg { display: none; }
  nav button { padding-inline: 15px; }
}
@media (max-width: 770px) {
  .game-hall { --hall-gutter: clamp(16px, 4.65vw, 24px); }
  .hall-topbar { height: 66px; padding-right: calc(var(--hall-gutter) - 5px); }
  nav { display: none; }
  .brand { font-size: 21px; gap: 7px; }
  .brand svg { width: 27px; }
  .hall-tools { gap: 3px; }
  .player-avatar { width: 32px; height: 32px; }
  .hall-content :deep(.hall-section-header) { padding-top: 14px; margin-bottom: 5px; }
  .hall-content :deep(.hall-section-header h2) { font-size: 20px; }
  .hall-content :deep(.hall-section-header button) { font-size: 13px; }
}
</style>
