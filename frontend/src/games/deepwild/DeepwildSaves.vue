<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Archive, ChevronDown, ChevronUp, RefreshCw, UsersRound } from '@lucide/vue'
import { storedAccessToken } from '../../access'
import { storedAccountToken } from '../../account'
import UiButton from '../../components/ui/UiButton.vue'
import type { SavedGameTarget } from '../../game-platform/types'
import { useArcadeStore } from '../../stores/arcade'
import { planets } from './index'

interface SaveSummary {
  id: string
  name: string
  partner: string
  day: number
  planet: typeof planets[number][0]
  crew: number
  hard: boolean
  updatedAt: string
  guest: boolean
  roomCode?: string
}

defineProps<{ guest?: boolean }>()
const emit = defineEmits<{ resume: [target: SavedGameTarget] }>()
const arcade = useArcadeStore()
const saves = ref<SaveSummary[]>([])
const loading = ref(false)
const error = ref('')
const expanded = ref(false)
const ready = computed(() => arcade.connected && arcade.membershipStatus === 'ready')
const shown = computed(() => expanded.value ? saves.value : saves.value.slice(0, 3))
const showGuestTip = computed(() => saves.value.some(save => save.guest))
const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})
let request: AbortController | undefined

async function refresh() {
  request?.abort()
  loading.value = false
  error.value = ''
  if (!ready.value) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  try {
    const access = storedAccessToken()
    const token = storedAccountToken()
    if (!access || !token) {
      error.value = '登录状态已失效，请重新登录。'
      return
    }
    const response = await fetch('/api/deepwild/saves', {
      headers: { 'X-Game-Hall-Access': access, Authorization: 'Bearer ' + token },
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!response.ok) throw new Error()
    const result = await response.json()
    if (controller.signal.aborted) return
    if (!result.ok || !Array.isArray(result.saves)) throw new Error()
    saves.value = result.saves
  } catch {
    if (!controller.signal.aborted) error.value = '无法读取双人存档，请刷新重试。'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function resume(save: SaveSummary) {
  emit('resume', { saveId: save.id, name: save.name, roomCode: save.roomCode })
}

function onVisible() {
  if (!document.hidden) void refresh()
}

// Re-check waiting rooms on reconnect, when returning from an invitation or
// after an entry failure (e.g. the partner has just closed the room).
watch([ready, () => arcade.activeRoomCode], refresh, { immediate: true })
watch(() => arcade.entryState, state => { if (state === 'error') void refresh() })
onMounted(() => document.addEventListener('visibilitychange', onVisible))
onBeforeUnmount(() => {
  request?.abort()
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <section class="deepwild-saves" aria-label="双人存档" :aria-busy="loading">
    <header>
      <h2><Archive :size="18" /> 双人存档 <small v-if="saves.length">{{ saves.length }}</small></h2>
      <button type="button" :disabled="!ready || loading" aria-label="刷新双人存档" @click="refresh">
        <RefreshCw :size="14" /> 刷新
      </button>
    </header>
    <p v-if="!ready" role="status">连接大厅后可查看双人存档。</p>
    <p v-else-if="error" role="status">{{ error }}</p>
    <p v-else-if="loading && !saves.length" role="status">正在读取双人存档…</p>
    <p v-else-if="!saves.length">双人着陆后会自动存档。下次任一人都可以从这里继续，邀请原来的同伴回到据点。</p>
    <template v-else>
      <div class="save-list">
        <article v-for="save in shown" :key="save.id" class="deepwild-save">
          <i class="save-planet" :class="save.planet" aria-hidden="true" />
          <div class="save-info">
            <h3>{{ save.name }} <small v-if="save.roomCode">房间 {{ save.roomCode }}</small></h3>
            <span><UsersRound :size="14" aria-hidden="true" />{{ save.partner }}<b v-if="save.guest">含游客</b></span>
          </div>
          <div class="save-world">
            <strong>{{ planets.find(([id]) => id === save.planet)?.[1] }} · 第 {{ save.day }} 天 · {{ save.crew }} 名居民</strong>
            <small>{{ save.hard ? '绝境' : '险境' }} · 更新于 <time :datetime="save.updatedAt">{{ dateFormat.format(new Date(save.updatedAt)) }}</time></small>
          </div>
          <UiButton
            compact variant="primary"
            :disabled="loading || !arcade.canEnter || (!!arcade.activeRoomCode && !arcade.switchTarget && arcade.activeRoomCode !== save.roomCode)"
            @click="resume(save)"
          >
            {{ save.roomCode ? '进入房间' : '继续据点' }}
          </UiButton>
        </article>
      </div>
      <button v-if="saves.length > 3" type="button" class="save-more" :aria-expanded="expanded" @click="expanded = !expanded">
        {{ expanded ? '收起存档' : '查看全部存档' }}
        <ChevronUp v-if="expanded" :size="16" /><ChevronDown v-else :size="16" />
      </button>
      <p>继续据点会为你和原同伴开启私密房间。新建双人房间会另存进度。</p>
    </template>
    <p v-if="guest || showGuestTip">含游客的存档在最后一次保存后保留 7 天。续玩需要原游客身份，游客凭证有效期为 7 天。长期游玩建议双方用注册账号开局。</p>
  </section>
</template>

<style scoped>
.deepwild-saves { margin-top: 20px; color: var(--text); }
header, h2, header button, .save-info span, .save-more { display: flex; align-items: center; gap: 8px; }
header { justify-content: space-between; min-height: 50px; }
h2, h3, p { margin: 0; }
h2 { font-size: 18px; font-weight: 600; }
h2 svg { color: var(--accent); }
small, p, header button, .save-info span, .save-more { font-size: 13px; color: var(--muted); }
header button, .save-more { background: none; border: 0; min-height: 42px; cursor: pointer; }
header button:enabled:hover, .save-more:hover { color: var(--accent); }
header button:disabled { cursor: default; }
p { line-height: 1.6; text-wrap: pretty; }
.save-list { display: grid; gap: 10px; margin: 3px 0 10px; }
.deepwild-save {
  display: grid; align-items: center; grid-template-columns: auto minmax(0, 1fr) minmax(230px, 1fr) auto;
  gap: 18px; padding: 16px 20px; border: 1px solid var(--line);
  border-radius: var(--radius-card); background: var(--surface-primary);
}
.save-planet {
  --planet: #54c6ae;
  width: 38px; height: 38px; margin: 0 5px; border-radius: 50%; position: relative;
  background:
    radial-gradient(circle at 32% 18%, #fff9, transparent 41%),
    radial-gradient(circle at 32% 24%, transparent 24%, #07152d88 67%, #07152de0 100%),
    var(--planet);
  box-shadow: inset 1px 1px 2px #fff8, 0 0 14px color-mix(in srgb, var(--planet) 21%, transparent);
}
.save-planet.rust { --planet: #ef9864; }
.save-planet.frost { --planet: #8eb5ed; }
.save-planet::after {
  content: ''; position: absolute; inset: 30% -24% 26%; border: 2px solid var(--planet);
  border-top-color: transparent; border-radius: 50%; transform: rotate(-24deg);
}
.save-info, .save-world { display: grid; gap: 5px; min-width: 0; overflow-wrap: anywhere; }
h3 { font-size: 16px; }
h3 small { display: inline-block; color: var(--accent); font-size: 12px; font-weight: 550; }
.save-info span { gap: 5px; }
.save-info b { font-size: 11px; color: var(--accent); white-space: nowrap; }
.save-world strong { font-size: 14px; font-weight: 550; color: var(--text-soft); }
.save-more { margin: 0 auto; }
@container (max-width: 680px) {
  .deepwild-saves { margin-top: 10px; }
  h2 { font-size: 16px; }
  .deepwild-save { padding: 14px; gap: 12px; grid-template-columns: auto minmax(0, 1fr) auto; }
  .save-world { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
  .save-world strong, .save-world small { font-size: 12px; }
  .deepwild-save > button { grid-column: 3; grid-row: 1; white-space: nowrap; }
  .save-planet { width: 30px; height: 30px; }
  .save-info span { flex-wrap: wrap; }
  h3 { font-size: 15px; }
}
@container (max-width: 330px) {
  .save-planet { display: none; }
  .save-info { grid-column: 1 / 3; }
}
</style>
