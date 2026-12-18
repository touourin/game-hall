<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowUp, ChevronLeft, Ellipsis, Gamepad2 } from '@lucide/vue'
import type { ArcadeGameKey } from '../../types/arcade'
import AvatarImage from '../AvatarImage.vue'
import { messageId, type Contact, type Message, type Page, type RequestFriends } from './friends'

const props = defineProps<{ peer: Contact; request: RequestFriends; invitationLobby?: string }>()
const emit = defineEmits<{
  sync: []
  back: []
  manage: [action: 'remove' | 'block']
  openRoom: [room: { gameKey: ArcadeGameKey; roomCode: string }]
}>()
const items = ref<Message[]>([])
const earlier = ref(false)
const sending = ref(false)
const loading = ref(false)
const menu = ref(false)
const error = ref('')
const input = ref('')
const timeline = ref<HTMLElement>()
const jump = ref(false)
const now = ref(Date.now())
const thread = { peer: props.peer.id, version: props.peer.version }
const last = computed(() => items.value.at(-1)?.seq ?? 0)
let active = true, queued = false, readThrough = 0, timer = 0
let retry: { text: string; lobbyId?: string; clientId: string } | undefined

function time(iso: string) {
  const d = new Date(iso)
  const day = d.toDateString() === new Date().toDateString() ? '' : (d.getMonth()+1) + '月' + d.getDate() + '日 '
  return day + d.toTimeString().slice(0, 5)
}
function handleError(e: unknown) {
  if (!active) return
  error.value = (e as Error).message
  emit('sync')
}
function nearBottom() {
  const el = timeline.value
  return !el || el.scrollHeight - el.clientHeight - el.scrollTop < 30
}
async function seen() {
  const seq = last.value
  if (!active || document.hidden || !document.hasFocus() || !nearBottom() || seq <= readThrough) return
  readThrough = seq
  jump.value = false
  try {
    await props.request('/read', { ...thread, seq })
    if (active) emit('sync')
  } catch (e) {
    if (readThrough === seq) readThrough = 0
    handleError(e)
  }
}
function bottom() {
  if (timeline.value) timeline.value.scrollTop = timeline.value.scrollHeight
  void seen()
}
async function load(older = false) {
  if (loading.value) { if (!older) queued = true; return }
  loading.value = true
  const el = timeline.value
  try {
    const cursor = older ? { before: items.value[0]?.seq } : last.value ? { after: last.value } : {}
    const page = await props.request<Page>('/history', { ...thread, ...cursor })
    if (!active) return
    // The reader may have scrolled while the network request was pending.
    const follow = !last.value || nearBottom()
    const height = el?.scrollHeight ?? 0
    if (older || !last.value) earlier.value = page.more
    else if (page.more) queued = true
    items.value = older ? [...page.items, ...items.value] : [...items.value, ...page.items]
    await nextTick()
    if (older && el) el.scrollTop += el.scrollHeight - height
    else if (follow) bottom()
    else if (page.items.length) jump.value = true
  } catch (e) { handleError(e) }
  finally {
    loading.value = false
    if (queued && active) { queued = false; void load() }
  }
}
async function send(invite = false) {
  const text = invite ? '' : input.value.trim()
  const lobbyId = invite ? props.invitationLobby : undefined
  if (sending.value || (!text && !lobbyId)) return
  const payload = retry?.text === text && retry.lobbyId === lobbyId
    ? retry : { text, lobbyId, clientId: messageId() }
  retry = payload
  error.value = ''
  sending.value = true
  try {
    await props.request<Message>('/send', { ...thread, invite, ...payload })
    if (!active) return
    retry = undefined
    if (!invite && text === input.value.trim()) input.value = ''
    emit('sync')
    await load()
  } catch (e) { handleError(e) }
  finally { sending.value = false }
}
async function openInvitation(seq: number) {
  if (sending.value) return
  sending.value = true
  try {
    const room = await props.request<{ gameKey: ArcadeGameKey; roomCode: string }>('/invitation', { ...thread, seq })
    if (active) emit('openRoom', room)
  } catch (e) { handleError(e) }
  finally { sending.value = false }
}
function onKey(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.isComposing || event.shiftKey || event.keyCode === 229) return
  event.preventDefault()
  void send()
}
function resume() {
  if (!document.hidden) { emit('sync'); void seen() }
}
onMounted(() => {
  void load()
  timer = window.setInterval(() => { now.value = Date.now() }, 5000)
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
})
watch(() => props.peer.lastSeq, n => { if (n && n > last.value) void load() })
onBeforeUnmount(() => {
  active = false
  window.clearInterval(timer)
  window.removeEventListener('focus', resume)
  document.removeEventListener('visibilitychange', resume)
})
</script>

<template>
  <header class="friend-title chat-head">
    <button aria-label="返回好友" @click="emit('back')"><ChevronLeft :size="22" /></button>
    <AvatarImage class="face" :name="peer.name" :src="peer.avatarUrl" />
    <span class="label"><strong>{{ peer.name }}</strong>
      <small>{{ peer.online == null ? '好友' : peer.online ? '在线' : '离线' }}</small>
    </span>
    <button aria-label="管理好友" :aria-expanded="menu" @click="menu = !menu"><Ellipsis :size="20" /></button>
  </header>
  <div v-if="menu" class="friend-actions">
    <button @click="emit('manage','remove')">删除好友</button>
    <button class="danger" @click="emit('manage','block')">拉黑</button>
  </div>
  <div ref="timeline" class="friend-history" aria-label="私聊记录" role="log" @scroll="seen">
    <button v-if="earlier" class="older" :disabled="loading" @click="load(true)">查看更早消息</button>
    <p v-if="!items.length && !loading && !error" class="friend-empty">开始和 {{ peer.name }} 聊天吧</p>
    <article v-for="m in items" :key="m.seq" :class="{ mine: m.mine }">
      <time :datetime="m.sentAt">{{ time(m.sentAt) }}</time>
      <div class="bubble">{{ m.body }}
        <template v-if="m.expiresAt">
          <small v-if="Date.parse(m.expiresAt) <= now">邀请已过期</small>
          <small v-else-if="m.mine">邀请已发送，5 分钟内有效</small>
          <button v-else class="pill" :disabled="sending" @click="openInvitation(m.seq)">前往房间</button>
        </template>
      </div>
    </article>
  </div>
  <button v-if="jump" class="older" @click="bottom">查看新消息 ↓</button>
  <div v-if="error" class="friends-status problem" role="alert">{{ error }} <button @click="error=''; load()">刷新</button></div>
  <button v-if="invitationLobby && peer.canInvite" class="send-invite" :disabled="sending" @click="send(true)">
    <Gamepad2 :size="17" /> 邀请加入我的房间
  </button>
  <form class="message-form" @submit.prevent="send()">
    <textarea v-model="input" rows="1" maxlength="500" aria-label="私聊消息" placeholder="发消息" @keydown="onKey" />
    <button class="pill" aria-label="发送消息" :disabled="!input.trim() || sending" type="submit"><ArrowUp :size="20" /></button>
  </form>
</template>
