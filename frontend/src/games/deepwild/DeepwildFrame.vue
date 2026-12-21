<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue'
import { ArrowLeft, CloudCheck, Orbit, Save, UsersRound } from '@lucide/vue'
import scene from 'virtual:deepwild-scene'
import { useArcadeStore } from '../../stores/arcade'
import { currentTheme } from '../../theme'
import { gameThemeMaterials } from '../../game-platform/presentation/gameThemeMaterials'
import type { ArcadeSnapshot } from '../../types/arcade'

const props = defineProps<{ accountId?: string; snapshot?: ArcadeSnapshot }>()
const emit = defineEmits<{ close: [] }>()
const arcade = useArcadeStore()
const iframe = ref<HTMLIFrameElement>()
const loadState = ref<'loading' | 'slow' | 'ready' | 'failed'>('loading')
const ready = computed(() => loadState.value === 'ready')
const retry = ref(0)
const url = computed(() => scene + '#' + new URLSearchParams(props.snapshot
  ? { mode: 'duo' }
  : { mode: 'solo', slot: props.accountId ?? 'guest' }))
const partner = computed(() => props.snapshot?.players.find(p => p.id !== props.snapshot?.self.id))
const connection = computed(() => {
  if (!props.snapshot) return '单人探险'
  if (!arcade.connected) return '正在重连…'
  return partner.value?.connected ? partner.value.name : '同伴暂离 · 已暂停'
})
const frame = computed(() => {
  const snapshot = props.snapshot
  if (!snapshot) return
  const next = arcade.realtimeFrame
  // A disconnect, return or pause may produce only a room snapshot.
  if (next && next.roomCode === snapshot.roomCode && next.gameId === snapshot.gameId
    && next.revision > snapshot.revision) return next
  return snapshot.game
})

const checkpoint = computed(() => frame.value?.save as
  { updatedAt: string; error: string; guest: boolean } | undefined)
const savedTime = computed(() => checkpoint.value?.updatedAt
  ? new Date(checkpoint.value.updatedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '')
const saving = ref(false)
const notice = ref('')
const saveFailed = ref(false)
let noticeTimer: ReturnType<typeof setTimeout>

async function saveOutpost() {
  if (saving.value || !checkpoint.value || !arcade.connected || !props.snapshot
    || props.snapshot.gameId !== arcade.snapshot?.gameId
    || props.snapshot.roomCode !== arcade.snapshot?.roomCode) return
  clearTimeout(noticeTimer)
  saving.value = true
  notice.value = ''
  try {
    saveFailed.value = !await arcade.rapidAction('save')
    notice.value = saveFailed.value ? arcade.error || '保存失败，请重试' : '据点已保存，双方均可从「双人存档」继续'
    noticeTimer = setTimeout(() => { notice.value = '' }, 3400)
  } finally {
    saving.value = false
    iframe.value?.focus()
  }
}

function post(data: Record<string, unknown>) {
  iframe.value?.contentWindow?.postMessage({ source: 'game-hall', ...data }, location.origin)
}
function sendFrame() {
  if (!ready.value || !frame.value) return
  post({ type: 'frame', frame: toRaw(frame.value) })
}
function sendTheme() {
  if (!ready.value) return
  const palette = gameThemeMaterials(currentTheme.value)
  post({ type: 'theme', theme: {
    edge: palette.metal.edge, scene: palette.scene.bottom, accent: palette.copy.onStage,
  } })
}
function saveLocal() {
  if (props.snapshot || !ready.value) return true
  const child = iframe.value?.contentWindow as (Window & { DeepwildHall?: {save(): boolean} }) | null
  return child?.DeepwildHall?.save() ?? true
}
function close() {
  if (!saveLocal() && !window.confirm('本机存档失败。退出会丢失未保存的进度，仍要退出吗？')) return
  emit('close')
}
async function receive(event: MessageEvent) {
  if (event.origin !== location.origin || event.source !== iframe.value?.contentWindow
    || event.data?.source !== 'deepwild') return
  const { type, action } = event.data
  if (type === 'ready') {
    clearTimeout(timer)
    loadState.value = 'ready'
    sendTheme()
    sendFrame()
    iframe.value?.focus()
  } else if (type === 'failed') {
    loadState.value = 'failed'
  } else if (type === 'close') {
    close()
  } else if (type === 'command' && props.snapshot && props.snapshot.phase === 'playing'
    && arcade.snapshot?.gameId === props.snapshot.gameId && arcade.snapshot?.roomCode === props.snapshot.roomCode) {
    if (!arcade.connected || !await arcade.rapidAction('command', action)) {
      post({ type: 'error', message: arcade.error || '连接中断，请重连后再操作' })
    }
  }
}
watch(frame, sendFrame)
watch(currentTheme, sendTheme)
let timer: ReturnType<typeof setTimeout>
function monitorLoad() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (loadState.value === 'loading') loadState.value = 'slow'
  }, 20000)
}
function reload() {
  loadState.value = 'loading'
  retry.value++
  monitorLoad()
}
onMounted(() => {
  window.addEventListener('message', receive)
  monitorLoad()
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(noticeTimer)
  window.removeEventListener('message', receive)
  saveLocal()
})
</script>

<template>
  <Teleport to="body">
    <section class="expedition-viewport" role="dialog" aria-modal="true" aria-label="深境纪元">
      <header>
        <button type="button" @click="close">
          <ArrowLeft :size="17" /> {{ snapshot ? '返回房间' : '返回大厅' }}
        </button>
        <strong><Orbit :size="18" /> 深境纪元 <span v-if="snapshot">· {{ snapshot.roomCode }}</span></strong>
        <div class="flight-controls">
          <div class="flight-status" :class="{ away: snapshot && (!partner?.connected || !arcade.connected) }">
            <UsersRound v-if="snapshot" :size="15" /><span>{{ connection }}</span>
          </div>
          <button
            v-if="checkpoint" type="button" class="save-outpost"
            aria-label="保存据点"
            :disabled="!arcade.connected || saving"
            :title="checkpoint.guest ? '游客需使用原来的有效游客身份续玩' : '保存给你和原来的搭档'"
            @click="saveOutpost"
          >
            <CloudCheck v-if="savedTime && !checkpoint.error" :size="16" />
            <Save v-else :size="16" />
            {{ saving ? '保存中…' : '保存据点' }}
            <small v-if="savedTime && !checkpoint.error">上次 {{ savedTime }}</small>
          </button>
        </div>
      </header>
      <div class="flight-view">
        <div v-if="notice || checkpoint?.error" class="save-notice" role="status"
          :class="{ problem: notice ? saveFailed : true }">{{ notice || checkpoint?.error }}</div>
        <iframe :key="retry" ref="iframe" :src="url" title="深境纪元 · 群星远征" allow="autoplay" />
        <div v-if="!ready" class="flight-loading" role="status">
          <template v-if="loadState !== 'loading'">
            <p v-if="loadState === 'slow'">星球还在载入，可以继续等待或重新加载。</p>
            <p v-else>星球画面载入失败，请重新加载。</p>
            <button type="button" @click="reload">重新加载</button>
          </template>
          <template v-else>正在载入星球…</template>
        </div>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.expedition-viewport {
  position: fixed; inset: 0; z-index: 500; display: flex; flex-direction: column;
  background: var(--surface-primary); color: var(--text); overscroll-behavior: contain;
}
.expedition-viewport header {
  display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: center;
  padding: env(safe-area-inset-top) max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));
  border-bottom: 1px solid var(--line); font-size: 13px; line-height: 1.25;
}
.expedition-viewport button, .flight-status, .expedition-viewport strong {
  display: flex; align-items: center; gap: 7px; white-space: nowrap;
}
.expedition-viewport button {
  min-height: 44px; justify-self: start; padding: 0 8px; background: transparent;
  color: var(--text); border: 0; border-radius: 10px; font: inherit; cursor: pointer;
}
.expedition-viewport button:hover { background: var(--control-surface); }
.expedition-viewport strong { letter-spacing: .05em; }
.flight-status { justify-self: end; min-width: 0; color: var(--text-soft); }
.flight-status span { overflow: hidden; text-overflow: ellipsis; }
.flight-status.away { color: var(--accent); }
.flight-controls { display: flex; align-items: center; gap: 10px; justify-content: flex-end; min-width: 0; }
.flight-controls .save-outpost { color: var(--accent); flex: none; }
.save-outpost small { font-variant-numeric: tabular-nums; color: var(--text-soft); }
.save-notice {
  position: absolute; right: 12px; top: 8px; z-index: 1; padding: 9px 14px; max-width: calc(100% - 24px);
  background: var(--surface-primary); border: 1px solid var(--line); color: var(--green);
  border-radius: 10px; font-size: 13px; pointer-events: none;
}
.save-notice.problem { color: var(--danger); }
@media (max-width: 990px) { .save-outpost small { display: none; } }
@media (max-width: 760px) {
  .expedition-viewport header { grid-template-columns: auto minmax(0, 1fr); gap: 6px; }
  .expedition-viewport strong { display: none; }
}
.flight-view { position: relative; flex: 1; min-height: 0; }
.flight-view iframe { display: block; width: 100%; height: 100%; border: 0; }
.flight-loading {
  position: absolute; inset: 0; display: grid; place-content: center; text-align: center;
  background: var(--surface-primary); color: var(--text-soft);
}
.flight-loading button { justify-self: center; background: var(--control-surface); }
@media (max-width: 450px) {
  .flight-controls { gap: 3px; }
  .flight-controls button { padding: 0 3px; }
}
</style>
