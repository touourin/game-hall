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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  document.body.innerHTML = ''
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

it('only marks a focused conversation as read and renders messages as plain text', async () => {
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  const request = vi.fn().mockResolvedValue({
    more: false,
    items: [{ mine: false, seq: 2, body: '<em>消息</em>', sentAt: '2026-12-15T01:12:00Z' }],
  })
  const wrapper = mount(FriendChat, { props: { peer, request, inviting: false } })
  await flushPromises()
  expect(wrapper.get('.bubble').text()).toBe('<em>消息</em>')
  expect(wrapper.find('em').exists()).toBe(false)
  expect(request).toHaveBeenCalledTimes(1)
  focus.mockReturnValue(true)
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
  expect(request).toHaveBeenCalledWith('/read', { peer: peer.id, version: peer.version, seq: 2 })
  expect(wrapper.find('.send-invite').exists()).toBe(false)
  await wrapper.setProps({ inviting: true })
  expect(wrapper.find('.send-invite').exists()).toBe(true)
  await wrapper.setProps({ peer: { ...peer, canInvite: false } })
  expect(wrapper.find('.send-invite').exists()).toBe(false)
  wrapper.unmount()
})

it('keeps the draft and idempotency key across a lost send acknowledgement', async () => {
  const request = vi.fn().mockResolvedValue({ items: [], more: false })
  const wrapper = mount(FriendChat, { props: { peer, request, inviting: false } })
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
