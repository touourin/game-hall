<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useArcadeStore } from '../../stores/arcade'
import type { ArcadeGameKey } from '../../types/arcade'
import BaseModal from '../ui/BaseModal.vue'
import AvatarImage from '../AvatarImage.vue'
import FriendChat from './FriendChat.vue'
import FriendDirectory from './FriendDirectory.vue'
import type { Action, Contact, Person, Preferences } from './friends'
import { useFriendSnapshot } from './useFriendSnapshot'

const props = defineProps<{ access: string; token: string; panel: { visible: boolean; badge: number } }>()
const emit = defineEmits<{ openRoom: [room: { gameKey: ArcadeGameKey; roomCode: string }] }>()
const { api, data, offline, refresh, sync } = useFriendSnapshot(props.access, props.token, () => props.panel.visible)
const arcade = useArcadeStore()
const tabs = { friends: '好友', requests: '申请', privacy: '隐私' } as const
const tab = ref<keyof typeof tabs>('friends')
const actionMessages: Record<Action, string> = {
  request: '已发送好友申请',
  accept: '已成为好友',
  cancel: '已撤回',
  decline: '已拒绝',
  block: '已加入黑名单',
  unblock: '已移出黑名单',
  remove: '已解除好友关系',
}
const privacy: Array<[keyof Preferences, string]> = [
  ['allowRequests', '允许通过昵称搜索并添加我'],
  ['showOnline', '向好友显示在线状态'],
  ['allowInvites', '接收好友的房间邀请'],
]
const busy = ref(false)
const error = ref('')
const tip = ref('')
const selected = ref('')
const friends = computed(() => (data.value?.people ?? []).filter(p => p.state === 'friend')
  .sort((a, b) => Number(!!b.unread) - Number(!!a.unread) || Number(!!b.online) - Number(!!a.online)))
const requests = computed(() => (data.value?.people ?? []).filter(p => ['incoming', 'outgoing'].includes(p.state)))
const pending = computed(() => requests.value.filter(p => p.state === 'incoming').length)
const blocked = computed(() => (data.value?.people ?? []).filter(p => p.state === 'blocked'))
const chat = computed(() => friends.value.find(p => p.version === selected.value))
const invitationLobby = computed(() =>
  arcade.connected && arcade.membershipStatus === 'ready' && arcade.membership?.canInviteFriends
    ? arcade.membership.gameId
    : undefined,
)
const confirm = ref<{ person: Contact; action: 'remove' | 'block' }>()
watch(data, () => {
  props.panel.badge = pending.value + friends.value.reduce((sum, row) => sum + (row.unread ?? 0), 0)
  if (selected.value && !chat.value) {
    back()
    tip.value = '好友关系已变更'
  }
})

onBeforeUnmount(() => {
  props.panel.visible = false
  props.panel.badge = 0
})
function back() {
  selected.value = ''
  confirm.value = undefined
  tip.value = error.value = ''
}
function close() {
  props.panel.visible = false
  back()
}
watch(() => props.panel.visible, open => {
  if (open) {
    tab.value = pending.value && !friends.value.some(p => p.unread) ? 'requests' : 'friends'
    void refresh()
  }
})
async function run(work: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = tip.value = ''
  try { await work() }
  catch (e) { error.value = (e as Error).message; sync() }
  finally { busy.value = false }
}
function change(person: Person, action: Action) {
  void run(async () => {
    const version = 'version' in person ? person.version : undefined
    await api('/relationship', { peer: person.id, version, action })
    back()
    await refresh()
    if (action === 'accept') tab.value = 'friends'
    if (action === 'request') tab.value = 'requests'
    tip.value = actionMessages[action]
  })
}
function privacyChange(key: keyof Preferences) {
  void run(async () => {
    if (!data.value) return
    await api('/preferences', { [key]: !data.value.settings[key] })
    await refresh()
  })
}
function prompt(person: Contact, action: 'remove' | 'block') {
  confirm.value = { person, action }
  void nextTick(() => document.querySelector<HTMLButtonElement>('.friend-confirm button')?.focus())
}
</script>

<template>
  <BaseModal v-if="panel.visible" aria-label="好友中心" close-label="关闭好友" panel-class="friend-modal" mobile-sheet
    @close="close">
    <section class="friends-panel">
      <div v-if="offline" class="friends-status problem" role="alert">{{ offline }} <button @click="refresh">重试</button></div>
      <template v-if="!chat">
        <header class="friend-title"><h2>好友</h2><small v-if="data">{{ friends.filter(f => f.online).length }} 人在线</small></header>
        <nav aria-label="好友分类">
          <button v-for="(label, key) in tabs" :key="key" :aria-pressed="tab === key"
            @click="tab = key; back()">{{ label }}<span v-if="key === 'requests' && pending"> {{ pending }}</span></button>
        </nav>
      </template>
      <div v-if="error || tip" class="friends-status" :class="{problem:error}" role="status">{{ error || tip }}</div>
      <div v-if="confirm" class="friend-confirm">
        <strong>确定{{ confirm.action === 'block' ? '拉黑' : '删除' }}「{{ confirm.person.name }}」？</strong>
        <p>{{ confirm.action === 'block' ? '解除好友关系，阻止对方申请、私聊和邀请。重新成为好友后，历史消息会恢复。' : '解除双方好友关系。聊天记录会保留，重新成为好友后可见。' }}</p>
        <button @click="confirm = undefined">取消</button>
        <button class="danger" :disabled="busy" @click="change(confirm.person, confirm.action)">确定{{ confirm.action === 'block' ? '拉黑' : '删除' }}</button>
      </div>
      <FriendChat v-else-if="chat" :key="chat.version" :peer="chat" :request="api" :invitation-lobby="invitationLobby"
        @back="back" @sync="sync" @manage="prompt(chat, $event)" @open-room="close(); emit('openRoom', $event)" />
      <div v-else-if="!data" class="friend-empty">{{ offline ? '好友列表暂时不可用' : '正在载入…' }}</div>
      <FriendDirectory v-else-if="tab === 'friends'" :request="api" :contacts="data.people" :friends="friends" :busy="busy"
        @add="change($event, 'request')" @chat="back(); selected = $event" @requests="tab = 'requests'; back()"
        @input="error = tip = ''" />
      <section v-else :key="tab" class="friend-list">
        <template v-if="tab === 'requests'">
          <div v-for="p in requests" :key="p.version" class="friend-row">
            <AvatarImage class="face" :src="p.avatarUrl" :name="p.name" />
            <span class="label"><strong>{{ p.name }}</strong><small>{{ p.state === 'incoming' ? '想加你为好友' : '等待对方通过' }}</small></span>
            <button v-if="p.state === 'outgoing'" :disabled="busy" @click="change(p,'cancel')">撤回</button>
            <div v-else class="request-actions">
              <button class="pill" :disabled="busy" @click="change(p,'accept')">通过</button>
              <button :disabled="busy" @click="change(p,'decline')">拒绝</button>
              <button class="danger" @click="prompt(p,'block')">拉黑</button>
            </div>
          </div>
          <div v-if="!requests.length" class="friend-empty">暂无好友申请</div>
        </template>
        <template v-else>
          <button v-for="[key, label] of privacy" :key="key" class="friend-row privacy" role="switch"
            :aria-checked="data.settings[key]" :disabled="busy" @click="privacyChange(key)">
            {{ label }} <i />
          </button>
          <h3>黑名单 · {{ blocked.length }}</h3>
          <div v-for="p in blocked" :key="p.version" class="friend-row">
            <AvatarImage class="face" :src="p.avatarUrl" :name="p.name" /><strong>{{ p.name }}</strong>
            <button :disabled="busy" @click="change(p,'unblock')">解除拉黑</button>
          </div>
          <p v-if="!blocked.length">没有拉黑的玩家</p>
        </template>
      </section>
    </section>
  </BaseModal>
</template>

<style>
.modal-card.friend-modal {
  width: min(460px, calc(100vw - 20px));
  height: min(650px, calc(100dvh - 36px));
  max-height: calc(100dvh - 24px);
  display: flex;
  flex-direction: column;
  padding: 0;
  text-align: left;
  overflow: hidden;
  background: var(--surface-elevated);
  color: var(--text);
}
.friends-panel {
  flex: 1; display: flex; flex-direction: column; gap: 14px; min-height: 0;
  padding: 17px 21px max(18px, env(safe-area-inset-bottom)); font-size: 14px;
  --friend-fill: color-mix(in srgb, var(--text) 6%, transparent);
}
.friends-panel button { min-height: 38px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: 0; background: transparent; color: var(--text-soft); font-size: 13px; font-weight: 600; cursor: pointer; }
.friends-panel button:disabled { opacity: .48; cursor: default; }
.friends-panel button:hover:not(:disabled) { color: var(--accent); }
.friends-panel button.pill { border-radius: 18px; padding: 0 14px; background: var(--primary-start); color: var(--primary-text); }
.friends-panel button.pill:hover:not(:disabled) { color: var(--primary-text); opacity: .88; }
.friends-panel .friend-title { display: flex; align-items: center; gap: 10px; padding-right: 45px; min-height: 42px; }
.friends-panel .friend-title h2 { margin: 0; color: var(--text); font-size: 24px; font-weight: 660; line-height: 1.25; }
.friends-panel small, .friends-panel p, .friends-panel time { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.friends-panel nav { display: flex; gap: 2px; padding: 3px; border-radius: 14px; background: var(--friend-fill); }
.friends-panel nav button { flex: 1; border-radius: 11px; min-height: 36px; }
.friends-panel nav button[aria-pressed=true] { background: var(--surface-raised); color: var(--text); box-shadow: var(--shadow-contact); }
.friends-panel .friend-search, .friends-panel .message-form { display: flex; align-items: center; gap: 8px; background: var(--friend-fill); border-radius: 15px; padding: 4px 7px 4px 13px; color: var(--muted); }
.friends-panel .friend-search:focus-within, .friends-panel .message-form:focus-within { outline: 2px solid var(--accent); }
.friends-panel input, .friends-panel textarea { min-width: 0; flex: 1; min-height: 36px; border: none; margin: 0; padding: 7px 0; outline: 0; background: transparent; color: var(--text); font-size: 16px; line-height: 1.4; resize: none; }
.friends-panel .friend-search button { color: var(--accent); }
.friends-panel .friend-search input:focus-visible { outline: none; }
.friends-panel .friend-search input::placeholder { color: var(--muted); }
.friend-list .search-summary { margin: 0; padding: 5px 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
.friend-list .discovery button { flex-shrink: 0; }
.friend-list, .friend-history { min-height: 0; flex: 1; overflow: auto; overscroll-behavior: contain; }
.friend-list .friend-row { display: flex; align-items: center; gap: 12px; text-align: left; width: 100%; min-height: 64px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.friend-list .friend-row > strong, .friends-panel .label { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.friends-panel .label { display: grid; gap: 4px; }
.friends-panel .label strong, .friends-panel .label small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.friends-panel .label strong { color: var(--text); font-size: 14px; }
.friends-panel .label small { font-weight: 400; }
.friend-list .talk b { color: white; background: #c72d47; border-radius: 18px; min-width: 22px; padding: 3px 6px; text-align: center; font-size: 11px; }
.friends-panel .face-wrap { display: flex; position: relative; }
.friends-panel .face { width: 42px; height: 42px; border-radius: 50%; }
.friends-panel .face-wrap i { position:absolute; bottom: 0; right: 0; width: 13px; height: 13px; border: 2px solid var(--surface-elevated); border-radius: 50%; background: #26bc80; }
.friend-list .privacy { justify-content: space-between; }
.friend-list .privacy i { width: 42px; height: 26px; border-radius: 18px; padding: 3px; background: var(--muted); }
.friend-list .privacy i::before { display: block; content: ''; width: 20px; height: 20px; border-radius: 50%; background: white; }
.friend-list .privacy[aria-checked=true] i { background: #26855c; }
.friend-list .privacy[aria-checked=true] i::before { margin-left: 16px; }
.friends-panel .danger, .friends-panel .problem { color: var(--red); }
.friends-panel .request-actions { display: flex; align-items: center; }
.friends-panel .friend-confirm { display: grid; grid-template-columns: 1fr 1fr; text-align: center; gap: 16px; margin: auto; overflow: auto; }
.friends-panel .friend-confirm strong, .friends-panel .friend-confirm p { grid-column: 1/-1; overflow-wrap: anywhere; }
.friends-panel .friend-confirm button { background: var(--friend-fill); border-radius: 12px; }
.friends-panel .friends-status { color: var(--text-soft); font-size: 13px; overflow-wrap: anywhere; }
.friends-panel .friends-status.problem { color: var(--red); }
.friends-panel .friend-empty { display: grid; justify-items: center; gap: 13px; padding: 15% 0 12px; color: var(--muted); font-size: 13px; }
.friends-panel .friend-empty strong { font-size: 17px; color: var(--text); }
.friends-panel .chat-head { border-bottom: 1px solid var(--line); padding-bottom: 12px; }
.friends-panel .chat-head .face { width: 36px; height: 36px; }
.friends-panel .friend-actions { display: flex; justify-content: space-around; border-radius: 12px; background: var(--friend-fill); }
.friend-history article { display: grid; justify-items: start; gap: 4px; padding: 6px 0; }
.friend-history article.mine { justify-items: end; }
.friend-history time { font-size: 10px; }
.friend-history .bubble { padding: 10px 14px; max-width: 87%; border-radius: 16px 16px 16px 4px; background: var(--friend-fill); overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.45; }
.friend-history .mine .bubble { border-radius: 16px 16px 4px 16px; background: #1664ce; color: white; }
.friend-history .bubble small, .friend-history .bubble button { display: block; margin-top: 8px; }
.friend-history .mine .bubble small { color: #e3f0ff; }
.friends-panel .message-form button { width: 36px; min-height: 36px; padding: 0; }
.friends-panel button.send-invite, .friends-panel button.older { display: flex; color: var(--accent); align-self: center; border-radius: 16px; background: var(--friend-fill); padding: 0 12px; margin: 0 auto; }
@media(max-width: 380px) {
  .friends-panel { padding-inline: 12px; }
  .friend-list .friend-row { gap: 6px; }
  .friend-list .request-actions .pill { padding-inline: 8px; }
}
@media(max-height: 480px) {
  .friends-panel { padding-block: 6px; gap: 5px; overflow: auto; }
  .friend-history, .friend-list { min-height: 88px; }
}
</style>
