import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createPinia } from 'pinia'
import FriendCenter from './FriendCenter.vue'
import FriendChat from './FriendChat.vue'
import { friendClient, type Contact } from './friends'

const socket = vi.hoisted(() => ({ on: vi.fn(), off: vi.fn() }))
vi.mock('../../socket', () => ({ socket }))

const peer: Contact = {
  id: 'player', version: 'a'.repeat(32), name: '白露', avatarUrl: '', updatedAt: '',
  state: 'friend', unread: 2, online: true, canInvite: true, lastSeq: 2,
}
const settings = { showOnline: true, allowRequests: true, allowInvites: true }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

async function mountSearch() {
  vi.useFakeTimers()
  const fetch = vi.fn().mockResolvedValue(Response.json({ settings, people: [peer] }))
  vi.stubGlobal('fetch', fetch)
  const wrapper = mount(FriendCenter, {
    props: { access: 'entry', token: 'session', panel: reactive({ visible: true, badge: 0 }) },
    global: { plugins: [createPinia()], stubs: { teleport: true } },
  })
  await flushPromises()
  return { wrapper, fetch, input: wrapper.get('.friend-search input') }
}

it('filters friends immediately, then shows multiple matches with actions bound to each player', async () => {
  const { wrapper, fetch, input } = await mountSearch()
  fetch.mockClear()
  fetch.mockResolvedValueOnce(Response.json({
    people: [
      { id: 'new', name: '白云', state: 'none', avatarUrl: '' },
      { id: 'pending', name: '白夜', state: 'outgoing', avatarUrl: '' },
      { id: 'incoming', name: '小白', state: 'incoming', avatarUrl: '' },
      { id: 'second', name: '小白兔', state: 'none', avatarUrl: '' },
    ],
    hasMore: true,
  }))
  await input.setValue('云')
  expect(wrapper.find('.talk').exists()).toBe(false)
  await input.setValue(' 白 ')
  expect(wrapper.get('.talk').text()).toContain('白露')
  expect(fetch).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(500)
  await flushPromises()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenCalledWith('/api/friends/search', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ name: '白' }),
  }))
  const rows = wrapper.findAll('.discovery')
  expect(rows.map(row => row.get('button').text())).toEqual(['加好友', '已申请', '待通过', '加好友'])
  expect(wrapper.text()).toContain('还有更多匹配')
  fetch.mockResolvedValueOnce(Response.json({ ok: true }))
  fetch.mockResolvedValueOnce(Response.json({ settings, people: [peer] }))
  await rows[3]!.get('button').trigger('click')
  await flushPromises()
  expect(fetch).toHaveBeenCalledWith('/api/friends/relationship', expect.objectContaining({
    body: JSON.stringify({ peer: 'second', action: 'request' }),
  }))
  expect(wrapper.text()).toContain('已发送好友申请')
  wrapper.unmount()
})

it('submits immediately, cancels outdated searches and never replaces a newer result', async () => {
  const { wrapper, fetch, input } = await mountSearch()
  fetch.mockClear()
  let resolveOld!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>(resolve => { resolveOld = resolve }))
  await input.setValue('月')
  await wrapper.get('.friend-search').trigger('submit')
  const previous = fetch.mock.calls[0]![1].signal
  await vi.advanceTimersByTimeAsync(500)
  expect(fetch).toHaveBeenCalledTimes(1)
  await input.setValue('月光')
  expect(previous.aborted).toBe(true)
  fetch.mockResolvedValueOnce(Response.json({ people: [], hasMore: false }))
  await wrapper.get('.friend-search').trigger('submit')
  await flushPromises()
  resolveOld(Response.json({ people: [{ id: 'stale', name: '旧月', state: 'none' }], hasMore: false }))
  await flushPromises()
  expect(wrapper.text()).toContain('没有找到匹配的玩家')
  expect(wrapper.find('.discovery').exists()).toBe(false)
  await input.setValue('云')
  await input.setValue('  ')
  await vi.advanceTimersByTimeAsync(500)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(wrapper.get('.talk').text()).toContain('白露')
  wrapper.unmount()
})

it('clears outdated add buttons when the same search fails or the user leaves the directory', async () => {
  const { wrapper, fetch, input } = await mountSearch()
  fetch.mockResolvedValueOnce(Response.json({
    people: [{ id: 'new', name: '小月', state: 'none' }], hasMore: false,
  }))
  await input.setValue('月')
  await wrapper.get('.friend-search').trigger('submit')
  await flushPromises()
  expect(wrapper.find('.discovery').exists()).toBe(true)
  fetch.mockResolvedValueOnce(Response.json({ detail: '稍后再试' }, { status: 429 }))
  await wrapper.get('.friend-search').trigger('submit')
  await flushPromises()
  expect(wrapper.text()).toContain('稍后再试')
  expect(wrapper.find('.discovery').exists()).toBe(false)
  fetch.mockReturnValueOnce(new Promise(() => {}))
  await wrapper.get('.friend-search').trigger('submit')
  const signal = fetch.mock.calls.at(-1)![1].signal
  await wrapper.findAll('nav button')[1]!.trigger('click')
  expect(signal.aborted).toBe(true)
  wrapper.unmount()
})

it('waits for the latest contacts when an action overlaps a background refresh', async () => {
  const { wrapper, fetch, input } = await mountSearch()
  fetch.mockResolvedValueOnce(Response.json({
    people: [{ id: 'new', name: '新朋友', state: 'none' }], hasMore: false,
  }))
  await input.setValue('新')
  await wrapper.get('.friend-search').trigger('submit')
  await flushPromises()
  let finish!: (response: Response) => void
  fetch.mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve }))
  fetch.mockResolvedValueOnce(Response.json({ ok: true }))
  fetch.mockResolvedValueOnce(Response.json({ settings, people: [
    peer, { id: 'new', name: '新朋友', state: 'outgoing', version: 'pending' },
  ] }))
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(150)
  await wrapper.get('.discovery button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).not.toContain('已发送好友申请')
  finish(Response.json({ settings, people: [peer] }))
  await flushPromises()
  expect(wrapper.text()).toContain('已发送好友申请')
  expect(wrapper.text()).toContain('新朋友')
  expect(wrapper.text()).toContain('撤回')
  wrapper.unmount()
})

it('counts requests and unread messages, cleans up the logged-out account and socket handlers', async () => {
  const panel = reactive({ visible: false, badge: 0 })
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      settings,
      people: [peer, { id: 'other', version: 'b', state: 'incoming', name: '岚' }],
    }),
  })
  vi.stubGlobal('fetch', fetch)
  const wrapper = mount(FriendCenter, {
    props: { access: 'entry', token: 'session', panel },
    global: { plugins: [createPinia()] },
  })
  await flushPromises()
  expect(panel.badge).toBe(3)
  expect(socket.on).toHaveBeenCalledWith('friends:changed', expect.any(Function))
  panel.visible = true
  await flushPromises()
  expect(document.querySelector('.friend-row.talk b')?.textContent).toBe('2')
  expect(document.querySelector('.friends-panel nav span')?.textContent?.trim()).toBe('1')
  wrapper.unmount()
  expect(socket.off).toHaveBeenCalledWith('friends:changed', expect.any(Function))
  expect(panel).toEqual({ visible: false, badge: 0 })
})

it.each([false, true])('keeps the read position while scrolled up, including other devices (mine=%s)', async mine => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const item = { mine: false, seq: 2, body: '历史', sentAt: '2026-12-15T01:12:00Z' }
  const request = vi.fn().mockResolvedValue({ items: [item], more: false })
  const wrapper = mount(FriendChat, { props: { peer, request } })
  await flushPromises()
  const timeline = wrapper.get('.friend-history').element
  Object.defineProperties(timeline, { scrollHeight: { value: 800 }, clientHeight: { value: 300 } })
  timeline.scrollTop = 500
  let finish!: (page: object) => void
  request.mockClear().mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await wrapper.setProps({ peer: { ...peer, lastSeq: 3 } })
  timeline.scrollTop = 150
  finish({ items: [{ ...item, mine, seq: 3, body: '新消息' }], more: false })
  await flushPromises()
  expect(timeline.scrollTop).toBe(150)
  expect(wrapper.text()).toContain('查看新消息')
  expect(request).toHaveBeenCalledTimes(1)
  await wrapper.get('.older').trigger('click')
  expect(request).toHaveBeenCalledWith('/read', { peer: peer.id, version: peer.version, seq: 3 })
  wrapper.unmount()
})

it('only marks a focused conversation as read and renders messages as plain text', async () => {
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  const request = vi.fn().mockResolvedValue({
    more: false,
    items: [{ mine: false, seq: 2, body: '<em>消息</em>', sentAt: '2026-12-15T01:12:00Z' }],
  })
  const wrapper = mount(FriendChat, { props: { peer, request } })
  await flushPromises()
  expect(wrapper.get('.bubble').text()).toBe('<em>消息</em>')
  expect(wrapper.find('em').exists()).toBe(false)
  expect(request).toHaveBeenCalledTimes(1)
  focus.mockReturnValue(true)
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
  expect(request).toHaveBeenCalledWith('/read', { peer: peer.id, version: peer.version, seq: 2 })
  expect(wrapper.find('.send-invite').exists()).toBe(false)
  await wrapper.setProps({ invitationLobby: 'lobby-a' })
  expect(wrapper.find('.send-invite').exists()).toBe(true)
  await wrapper.setProps({ peer: { ...peer, canInvite: false } })
  expect(wrapper.find('.send-invite').exists()).toBe(false)
  wrapper.unmount()
})

it('only retries an invitation with the same id for the same lobby', async () => {
  const request = vi.fn().mockResolvedValue({ items: [], more: false })
  const wrapper = mount(FriendChat, { props: { peer, request, invitationLobby: 'first' } })
  await flushPromises()
  for (const lobby of ['first', 'first', 'second']) {
    await wrapper.setProps({ invitationLobby: lobby })
    request.mockRejectedValueOnce(new Error('连接超时'))
    await wrapper.get('.send-invite').trigger('click')
    await flushPromises()
  }
  const sent = request.mock.calls.filter(([path]) => path === '/send').map(([, payload]) => payload)
  expect(sent.map(item => item.lobbyId)).toEqual(['first', 'first', 'second'])
  expect(sent[0].clientId).toBe(sent[1].clientId)
  expect(sent[1].clientId).not.toBe(sent[2].clientId)
  wrapper.unmount()
})

it('keeps the draft and idempotency key across a lost send acknowledgement', async () => {
  const request = vi.fn().mockResolvedValue({ items: [], more: false })
  const wrapper = mount(FriendChat, { props: { peer, request } })
  await flushPromises()
  await wrapper.get('textarea').setValue('再试一次')
  request.mockRejectedValueOnce(new Error('连接超时'))
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(wrapper.get('textarea').element.value).toBe('再试一次')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  const sent = request.mock.calls.filter(([path]) => path === '/send')
  expect(sent).toHaveLength(2)
  expect(sent[0]![1].clientId).toMatch(/^[a-f0-9]{32}$/)
  expect(sent[0]![1]).toEqual(sent[1]![1])
  expect(wrapper.get('textarea').element.value).toBe('')
  wrapper.unmount()
})

it('sends private requests with both credentials and never retries with an expired session', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) })
  vi.stubGlobal('fetch', fetch)
  const lifetime = new AbortController()
  const api = friendClient('entry', 'account', lifetime.signal)
  await api('/preferences', { showOnline: false })
  expect(fetch).toHaveBeenCalledWith('/api/friends/preferences', expect.objectContaining({
    method: 'PATCH', cache: 'no-store',
    headers: expect.objectContaining({ 'X-Game-Hall-Access': 'entry', Authorization: 'Bearer account' }),
  }))
  lifetime.abort()
  await expect(api('/history', {})).rejects.toThrow('账号已退出')
  expect(fetch).toHaveBeenCalledTimes(1)
})
