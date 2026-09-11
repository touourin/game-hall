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
    roomCode: 'TEST', gameKey: 'gomoku', gameName: '五子棋', roomName: '测试房间',
    playerId: 'p1', mode: 'player', phase: 'lobby', roundNumber: 0,
    isActive: false, isSolo: false,
  }
}

function roomSnapshot(): ArcadeSnapshot {
  return {
    roomCode: 'TEST', gameKey: 'gomoku', phase: 'lobby', roundNumber: 0,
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
