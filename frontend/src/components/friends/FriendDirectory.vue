<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, Search, UserPlus, UsersRound } from '@lucide/vue'
import { useLatestAsyncResource } from '../../composables/useLatestAsyncResource'
import AvatarImage from '../AvatarImage.vue'
import type { Contact, Person, RequestFriends } from './friends'

const props = defineProps<{
  request: RequestFriends
  contacts: Contact[]
  friends: Contact[]
  busy: boolean
}>()
const emit = defineEmits<{
  add: [person: Person]
  chat: [version: string]
  requests: []
  input: []
}>()

type SearchResult = { people: Person[]; hasMore: boolean }
const name = ref('')
const query = computed(() => name.value.trim().replace(/\s+/g, ' '))
const { data: result, error: searchError, loading: searching, reset, execute } =
  useLatestAsyncResource<SearchResult | null>(() => null, '查找失败，请稍后再试')
const matchingFriends = computed(() => {
  const key = query.value.toLowerCase()
  return props.friends.filter(person => person.name.toLowerCase().includes(key))
})
const discoveries = computed(() => {
  // A socket refresh may have changed a relationship since the search began.
  const contacts = new Map(props.contacts.map(person => [person.id, person]))
  return (result.value?.people ?? [])
    .map(person => contacts.get(person.id) ?? person)
    .filter(person => person.state !== 'friend' && person.state !== 'blocked')
})

let timer: number | undefined
function search() {
  if (!query.value || searching.value) return
  window.clearTimeout(timer)
  void execute(signal => props.request<SearchResult>('/search', { name: query.value }, signal))
}

watch(query, (value, _, onCleanup) => {
  emit('input')
  reset()
  if (!value) return
  timer = window.setTimeout(search, 450)
  onCleanup(() => window.clearTimeout(timer))
}, { flush: 'sync' })
</script>

<template>
  <form class="friend-search" role="search" @submit.prevent="search">
    <Search :size="18" />
    <input v-model="name" type="search" aria-label="游戏昵称" maxlength="12" autocomplete="off"
      enterkeyhint="search" placeholder="输入部分或完整游戏昵称" />
    <button type="submit" :disabled="!query || searching || busy">查找</button>
  </form>
  <section :key="query" class="friend-list">
    <div v-if="query" class="search-summary" role="status">
      <span v-if="searchError" class="problem">{{ searchError }}</span>
      <span v-else-if="searching">正在查找玩家…</span>
      <span v-else-if="!result">按游戏昵称搜索</span>
      <span v-else-if="discoveries.length">其他玩家 · {{ discoveries.length }}</span>
      <span v-else-if="!matchingFriends.length">没有找到匹配的玩家，试试更短的昵称</span>
      <span v-else>没有匹配的新玩家</span>
    </div>
    <div v-for="person in discoveries" :key="person.id" class="friend-row discovery">
      <AvatarImage class="face" :src="person.avatarUrl" :name="person.name" />
      <strong>{{ person.name }}</strong>
      <button v-if="person.state === 'none'" class="pill" :disabled="busy" @click="emit('add', person)">
        <UserPlus :size="15" /> 加好友
      </button>
      <button v-else @click="emit('requests')">
        {{ person.state === 'outgoing' ? '已申请' : '待通过' }}
      </button>
    </div>
    <p v-if="result?.hasMore" class="search-summary">还有更多匹配，输入更长的昵称缩小范围</p>
    <h3 v-if="query && matchingFriends.length" class="search-summary">我的好友 · {{ matchingFriends.length }}</h3>
    <button v-for="f in matchingFriends" :key="f.id" class="friend-row talk" @click="emit('chat', f.version)">
      <span class="face-wrap"><AvatarImage class="face" :src="f.avatarUrl" :name="f.name" /><i v-if="f.online" /></span>
      <span class="label"><strong>{{ f.name }}</strong><small>{{ f.preview || (f.online ? '在线' : f.online === false ? '离线' : '发消息') }}</small></span>
      <b v-if="f.unread">{{ f.unread > 99 ? '99+' : f.unread }}</b>
      <ChevronRight :size="16" />
    </button>
    <div v-if="!friends.length && !query" class="friend-empty">
      <UsersRound :size="36" />
      <strong>添加第一位好友</strong>
      <span>输入昵称中的几个字，就能查找玩家</span>
    </div>
  </section>
</template>
