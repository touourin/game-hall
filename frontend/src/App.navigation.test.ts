import { createPinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { GAME_CATALOG } from './gameCatalog'
import { createAppRouter } from './router'
import { useArcadeStore } from './stores/arcade'
import type { AckResponse } from './socket'
import type { ArcadeMembership, ArcadeSnapshot } from './types/arcade'
import App from './App.vue'

const mocks = vi.hoisted(() => ({
  emitWithAck: vi.fn(),
  validateAccountToken: vi.fn(),
  requestAccessToken: vi.fn(),
  socket: {
    connected: true,
    on: vi.fn(), off: vi.fn(), emit: vi.fn(), connect: vi.fn(), disconnect: vi.fn(),
  },
}))

vi.mock('./socket', () => ({
  emitWithAck: mocks.emitWithAck,
  socket: mocks.socket,
  setSocketAccessToken: vi.fn(),
  setSocketAccountToken: vi.fn(),
}))
vi.mock('./account', async importOriginal => ({
  ...await importOriginal<typeof import('./account')>(),
  validateAccountToken: mocks.validateAccountToken,
}))
vi.mock('./access', async importOriginal => ({
  ...await importOriginal<typeof import('./access')>(),
  requestAccessToken: mocks.requestAccessToken,
}))

let wrapper: VueWrapper | undefined
let store: ReturnType<typeof useArcadeStore> | undefined

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('game-hall:account-token', 'navigation-test')
  mocks.requestAccessToken.mockResolvedValue('access-test')
  mocks.validateAccountToken.mockResolvedValue({
    id: 'account-1', username: 'tester', playerName: '测试玩家', createdAt: '2026-09-11',
  })
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: null, membershipVersion: 1 })
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('scrollY', 0)
})

afterEach(() => {
  wrapper?.unmount()
  store?.$dispose()
  vi.unstubAllGlobals()
})

async function openApp(path: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  const pinia = createPinia()
  store = useArcadeStore(pinia)
  wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        // The room's game renderer is unrelated to navigation and may require
        // a full game state. Keep its public back event and label contract.
        ArcadeRoom: {
          props: ['backLabel'], emits: ['back'],
          template: '<button class="room-back" @click="$emit(\'back\')">{{ backLabel }}</button>',
        },
      },
    },
  })
  await flushPromises()
  return { router, wrapper, store }
}

function activeMember(): ArcadeMembership {
  return {
    gameId: 'lobby-1', roomCode: 'TEST', gameKey: 'gomoku', gameName: '五子棋', roomName: '测试房间',
    playerId: 'p1', mode: 'player', phase: 'lobby', roundNumber: 0,
    isActive: false, isSolo: false,
  }
}

function roomSnapshot(): ArcadeSnapshot {
  return {
    gameId: 'lobby-1', roomCode: 'TEST', gameKey: 'gomoku', phase: 'lobby', roundNumber: 0,
    revision: 1, self: { id: 'p1' },
  } as ArcadeSnapshot
}

const categoryCases = [
  { id: 'board', name: '棋类竞技', game: GAME_CATALOG.find(game => game.key === 'gomoku')! },
  ...GAME_CATALOG.filter(game => game.key === 'plugin-cheat-poker').map(game => ({
    id: 'community', name: '社区游戏', game,
  })),
]

it.each(categoryCases)('returns from $game.name to its category and restores the list position', async ({ id, name, game }) => {
  const { router, wrapper } = await openApp('/')
  await wrapper.get(`[aria-label="查看${name}分类"]`).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe(`/categories/${id}`)

  vi.stubGlobal('scrollY', 680)
  await wrapper.get(`[aria-label="打开${game.name}"]`).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe(`/games/${game.key}`)

  vi.stubGlobal('scrollY', 0)
  await wrapper.get(`[aria-label="返回${name}"]`).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe(`/categories/${id}`)
  expect(wrapper.get('.category-detail-header').text()).toContain(name)
  expect(window.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 680 }))

  await wrapper.get('[aria-label="返回游戏分类"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/')
  expect(wrapper.findAll('.game-category-card')).toHaveLength(6)
})

it('opens code entry from the featured game and returns directly to the hall', async () => {
  const { router, wrapper } = await openApp('/')
  await wrapper.get('.hall-hub .ghost').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.action).toBe('join')
  expect(wrapper.find('.room-code-input').exists()).toBe(true)
  await wrapper.get('[aria-label="返回大厅"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/')
})

it('starts a fresh form when switching games or reopening a different entry action', async () => {
  const { router, wrapper } = await openApp('/games/gomoku?action=join')
  await wrapper.get('.room-code-input').setValue('TEST')
  await router.push('/games/avalon')
  await flushPromises()
  expect(wrapper.find('.room-code-input').exists()).toBe(false)
  await router.push('/games/avalon?action=join')
  await flushPromises()
  expect(wrapper.get<HTMLInputElement>('.room-code-input').element.value).toBe('')
})

it('provides each parent even when an invitation is opened without browsing history', async () => {
  const { router, wrapper } = await openApp('/games/gomoku/rooms/TEST')
  await wrapper.get('[aria-label="返回游戏入口"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/games/gomoku')
  await wrapper.get('[aria-label="返回棋类竞技"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/categories/board')
})

it('renders a category after a direct load and keeps membership updates on that page', async () => {
  const { router, wrapper, store } = await openApp('/categories/board')
  expect(wrapper.get('.category-detail-header').text()).toContain('棋类竞技')
  store.membership = activeMember()
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/categories/board')
  expect(wrapper.find('[aria-label="打开五子棋"]').exists()).toBe(true)
})

it('detaches the room view while preserving the seat when returning to the game entry', async () => {
  const { router, wrapper, store } = await openApp('/games/gomoku')
  const member = activeMember()
  store.membership = member
  store.snapshot = roomSnapshot()
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: member, membershipVersion: 2 })
  const leave = vi.spyOn(store, 'leaveRoom')
  const detach = vi.spyOn(store, 'detachRoom')
  await router.push('/games/gomoku/rooms/TEST')
  await flushPromises()

  await wrapper.get('.room-back').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/games/gomoku')
  expect(detach).toHaveBeenCalledOnce()
  expect(leave).not.toHaveBeenCalled()
  expect(store.snapshot).toBeNull()
  expect(store.activeRoomCode).toBe('TEST')
})

it('returns a closed room to its game entry without redirecting unrelated pages', async () => {
  const { router, store } = await openApp('/games/gomoku/rooms/TEST')
  store.closedRoomCode = 'TEST'
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/games/gomoku')

  await router.push('/categories/board')
  store.closedRoomCode = 'OTHER'
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/categories/board')
})

it('switches from a waiting room without prompting on an invitation', async () => {
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: activeMember(), membershipVersion: 2 })
  const { wrapper, store, router } = await openApp('/games/go/rooms/NEXT')
  const join = wrapper.get('.match-primary-action')
  expect(join.attributes('disabled')).toBeUndefined()
  const next = { ...activeMember(), roomCode: 'NEXT', gameKey: 'go', playerId: 'p2' }
  mocks.emitWithAck.mockResolvedValueOnce({
    ok: true, membership: next, membershipVersion: 3, playerId: 'p2',
    snapshot: { ...roomSnapshot(), roomCode: 'NEXT', gameKey: 'go', self: { id: 'p2' } },
  })
  await join.trigger('click')
  expect(document.querySelector('.room-switch-modal')).toBeNull()
  await flushPromises()
  expect(mocks.emitWithAck).toHaveBeenLastCalledWith('arcade:join', {
    game_key: 'go', room_code: 'NEXT',
    switch_from: { game_id: 'lobby-1', room_code: 'TEST', player_id: 'p1', round_number: 0, membership_version: 2, abandon: false },
  })
  expect(store.snapshot?.roomCode).toBe('NEXT')
  expect(router.currentRoute.value.fullPath).toBe('/games/go/rooms/NEXT')
})

it('requires fresh consent after the first round is replaced by a different first round', async () => {
  const playing = { ...activeMember(), gameId: 'match-1', isActive: true, phase: 'playing', roundNumber: 1 }
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: playing, membershipVersion: 2 })
  const { wrapper, store } = await openApp('/games/hanoi')
  const start = wrapper.get('.solo-start-button')
  await start.trigger('click')
  expect(document.querySelector('.room-switch-modal .confirm')?.textContent).toContain('认输并退出')
  document.querySelector<HTMLButtonElement>('.room-switch-modal .cancel')!.click()
  await flushPromises()
  expect(store.activeRoomCode).toBe('TEST')
  expect(mocks.emitWithAck).toHaveBeenCalledTimes(1)
  await start.trigger('click')
  mocks.emitWithAck.mockResolvedValue({
    ok: true, membership: { ...playing, gameId: 'match-2' },
    membershipVersion: 3,
  })
  await store.syncActiveRoom()
  expect(document.querySelector('.room-switch-modal')).toBeNull()
  await start.trigger('click')
  const confirm = document.querySelector<HTMLButtonElement>('.room-switch-modal .confirm')!
  expect(confirm.textContent).toContain('认输并退出')
  mocks.emitWithAck.mockResolvedValueOnce({ ok: false, error: '创建失败' })
  confirm.click()
  await flushPromises()
  expect(mocks.emitWithAck).toHaveBeenCalledWith('arcade:create', expect.objectContaining({
    game_key: 'hanoi',
    switch_from: { game_id: 'match-2', room_code: 'TEST', player_id: 'p1', round_number: 1, membership_version: 3, abandon: true },
  }))
  expect(store.activeRoomCode).toBe('TEST')
  expect(store.entryError).toBe('创建失败')
  expect(mocks.emitWithAck.mock.calls.map(([event]) => event)).not.toContain('arcade:start')
})

it('continues to restore the existing seat without a switch prompt', async () => {
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: activeMember(), membershipVersion: 2 })
  const { wrapper } = await openApp('/games/gomoku')
  await wrapper.get('.match-mode-control button:last-child').trigger('click')
  await wrapper.get('.room-code-input').setValue('test')
  await wrapper.get('.match-primary-action').trigger('click')
  await flushPromises()
  expect(document.querySelector('.room-switch-modal')).toBeNull()
  expect(mocks.emitWithAck).toHaveBeenCalledWith('arcade:join', { game_key: 'gomoku', room_code: 'TEST' })
})

it('does not restore a late room reply after returning to the category during entry', async () => {
  const { router, wrapper, store } = await openApp('/games/gomoku')
  let resolveJoin!: (response: AckResponse) => void
  const pending = new Promise<AckResponse>(resolve => { resolveJoin = resolve })
  const member = activeMember()
  mocks.emitWithAck.mockImplementation((event: string) => event === 'arcade:join'
    ? pending
    : Promise.resolve({ ok: true, membership: member, membershipVersion: 2 }))
  const entering = store.joinRoom('gomoku', 'TEST')
  await wrapper.get('[aria-label="返回棋类竞技"]').trigger('click')
  await flushPromises()

  resolveJoin({ ok: true, membership: member, membershipVersion: 2, playerId: 'p1', snapshot: roomSnapshot() })
  expect(await entering).toBe(false)
  expect(router.currentRoute.value.fullPath).toBe('/categories/board')
  expect(store.snapshot).toBeNull()
  expect(store.activeRoomCode).toBe('TEST')
})

it('keeps login and seat details on a maintenance response', async () => {
  localStorage.setItem('game-hall:arcade-session', '{"roomCode":"KEEP","gameKey":"gomoku"}')
  mocks.validateAccountToken.mockRejectedValue(new Error('maintenance'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, {
    status: 503,
    headers: { 'X-Game-Hall-Maintenance': '1' },
  })))
  const app = await openApp('/')
  expect(app.wrapper.text()).toContain('游戏大厅维护中')
  expect(localStorage.getItem('game-hall:account-token')).toBe('navigation-test')
  expect(localStorage.getItem('game-hall:arcade-session')).toContain('KEEP')
})

it('offers an explicit refresh for a missing chunk without clearing the room', async () => {
  const app = await openApp('/')
  const saved = '{"roomCode":"KEEP","gameKey":"gomoku"}'
  localStorage.setItem('game-hall:arcade-session', saved)
  const failure = new Event('vite:preloadError', { cancelable: true })
  window.dispatchEvent(failure)
  window.dispatchEvent(new Event('vite:preloadError'))
  await flushPromises()
  expect(failure.defaultPrevented).toBe(true)
  expect(app.wrapper.text()).toContain('刷新页面')
  expect(localStorage.getItem('game-hall:arcade-session')).toBe(saved)
})

it('checks compatibility after reconnect and only suggests an update in the hall', async () => {
  let minimum = 1
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    clientProtocolMin: minimum, clientProtocolMax: 2, emailVerification: false,
  })))
  const { router, wrapper, store } = await openApp('/')
  const reconnect = mocks.socket.on.mock.calls.find(([event]) => event === 'connect')![1]
  expect(wrapper.text()).not.toContain('版本不兼容')
  minimum = 2
  reconnect()
  await flushPromises()
  expect(wrapper.text()).toContain('版本不兼容')
  expect(wrapper.text()).toContain('刷新页面')
  store.membership = activeMember()
  store.snapshot = roomSnapshot()
  await router.push('/games/gomoku/rooms/TEST')
  await flushPromises()
  expect(wrapper.text()).not.toContain('版本不兼容')
  expect(store.snapshot?.self.id).toBe('p1')
  await router.push('/categories/board')
  await flushPromises()
  expect(wrapper.text()).toContain('版本不兼容')
  minimum = 1
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
  expect(wrapper.text()).not.toContain('版本不兼容')
  expect(localStorage.getItem('game-hall:account-token')).toBe('navigation-test')
})

it('ignores a delayed maintenance probe from before a successful reconnect', async () => {
  let finish!: (value: Response) => void
  const pending = new Promise<Response>(resolve => { finish = resolve })
  vi.stubGlobal('fetch', vi.fn((path: string) => path === '/api/health'
    ? pending : Promise.resolve(Response.json({ emailVerification: false }))))
  const { wrapper } = await openApp('/')
  const emit = (name: string) => mocks.socket.on.mock.calls
    .filter(([event]) => event === name).forEach(([, handler]) => handler())
  emit('connect_error')
  emit('connect')
  finish(new Response(null, { status: 503, headers: { 'X-Game-Hall-Maintenance': '1' } }))
  await flushPromises()
  expect(wrapper.text()).not.toContain('游戏大厅维护中')
  expect(wrapper.find('.hall-hub').exists()).toBe(true)
})
