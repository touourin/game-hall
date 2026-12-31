<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { gameRegistration } from '../game-platform/registry'
import type { PersistentClient } from '../plugin-sdk'
import { socket } from '../socket'
import UiButton from './ui/UiButton.vue'

const props = defineProps<{ gameKey: string; guest?: boolean }>()
const emit = defineEmits<{ exit: []; login: [] }>()
const entry = computed(() => gameRegistration(props.gameKey))
const dialog = ref<HTMLDialogElement>()
const error = ref('')
const connected = ref(false)

interface Reply {
  ok: boolean
  error?: string
  version: number
  space: string | null
  serverTime: number
  snapshot: unknown
  result: unknown
}

const latest = shallowRef<Reply>()
const listeners = new Set<(state: unknown, time: number) => void>()
let epoch = 0
let queue = Promise.resolve()
let timer: ReturnType<typeof setInterval>
let refreshPending = false
let clockOffset = 0
let bestLatency = Infinity

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job)
  queue = result.then(() => {}, () => {})
  return result
}

async function request(action: string, payload = {}, previous = latest.value): Promise<unknown> {
  const attempt = epoch
  if (!socket.connected || props.guest) throw new Error('连接已断开，请稍后重试。')
  const start = performance.now()
  const reply: Reply = await socket.timeout(8000).emitWithAck('persistent:request', {
    game_key: props.gameKey, action, payload, version: previous?.version, space: previous?.space,
  })
  if (attempt !== epoch) throw new Error('连接已经变化。')
  if (!reply.ok) {
    throw new Error(reply.error || '操作未完成，请重试。')
  }
  const end = performance.now()
  if (end - start < bestLatency) {
    bestLatency = end - start
    clockOffset = reply.serverTime - (start + end) / 2
  }
  error.value = ''
  latest.value = reply
  connected.value = true
  for (const receive of listeners) receive(reply.snapshot, end + clockOffset)
  return reply.result
}

const client: PersistentClient = {
  subscribe(receive) {
    listeners.add(receive)
    if (latest.value) receive(latest.value.snapshot, performance.now() + clockOffset)
    return () => listeners.delete(receive)
  },
  async command<R>(action: string, payload = {}) {
    if (!connected.value || ['open', 'close', 'sync'].includes(action)) throw new Error('尚未连接游戏。')
    const before = latest.value
    const attempt = epoch
    return enqueue(async () => {
      if (attempt !== epoch) throw new Error('连接已经变化。')
      try {
        return await request(action, payload, before) as R
      } catch (reason) {
        refresh()
        throw reason
      }
    })
  },
  exit: () => emit('exit'),
}

function open() {
  if (!socket.connected || props.guest) return
  const attempt = ++epoch
  connected.value = false
  bestLatency = Infinity
  error.value = ''
  void enqueue(async () => {
    if (attempt === epoch) await request('open')
  }).catch(reason => {
    if (attempt === epoch) error.value = reason.message
  })
}

function offline() {
  ++epoch
  connected.value = false
}

function refresh(message?: { game_key: string }) {
  if (!socket.connected || refreshPending || (message && message.game_key !== props.gameKey)) return
  refreshPending = true
  const attempt = epoch
  void enqueue(async () => {
    refreshPending = false
    if (attempt === epoch && connected.value) await request('sync')
  }).catch(reason => {
    if (attempt === epoch) error.value = reason.message
  })
}

function focus() {
  if (document.visibilityState === 'visible') refresh()
}

onMounted(() => {
  dialog.value?.showModal()
  if (props.guest) return
  socket.on('connect', open)
  socket.on('disconnect', offline)
  socket.on('persistent:refresh', refresh)
  document.addEventListener('visibilitychange', focus)
  timer = setInterval(() => refresh(), 30000)
  open()
})

onBeforeUnmount(() => {
  offline()
  dialog.value?.close()
  if (props.guest) return
  clearInterval(timer)
  document.removeEventListener('visibilitychange', focus)
  socket.off('connect', open)
  socket.off('disconnect', offline)
  socket.off('persistent:refresh', refresh)
  if (socket.connected) socket.emit('persistent:request', { game_key: props.gameKey, action: 'close' })
})
</script>

<template>
  <dialog ref="dialog" class="persistent-game" :aria-label="entry?.catalog.name" @cancel.prevent="emit('exit')">
    <component v-if="latest && !guest && entry" :is="entry.presentation.component" :client="client" />
    <section v-if="guest || error || !connected" role="status" class="persistent-notice">
      <h2>{{ entry?.catalog.name }}</h2>
      <p>{{ guest ? '请先登录大厅注册账号，再进入游戏。' : error || '正在连接游戏…' }}</p>
      <div>
        <UiButton @click="emit('exit')">返回</UiButton>
        <UiButton v-if="guest" variant="primary" @click="emit('login')">退出游客并登录</UiButton>
        <UiButton v-else-if="error" variant="primary" @click="open">重试</UiButton>
      </div>
    </section>
  </dialog>
</template>

<style scoped>
.persistent-game {
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 0;
  border: 0;
  overflow: hidden;
  background: var(--surface);
  color: var(--text);
}
.persistent-notice {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 16px;
  padding: 24px;
  background: var(--surface);
}
.persistent-notice div { display: flex; gap: 12px; }
</style>
