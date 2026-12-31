import { flushPromises, mount } from '@vue/test-utils'
import { socket } from '../socket'
import PersistentGame from './PersistentGame.vue'

const transport = vi.hoisted(() => {
  const handlers = new Map<string, (event?: unknown) => void>()
  const send = vi.fn()
  return {
    handlers, send,
    socket: {
      connected: true,
      on: (name: string, fn: () => void) => handlers.set(name, fn),
      off: (name: string) => handlers.delete(name),
      timeout: () => ({ emitWithAck: send }),
      emit: vi.fn(),
    },
  }
})
vi.mock('../socket', () => ({ socket: transport.socket }))
vi.mock('../game-platform/registry', () => ({
  gameRegistration: () => ({
    catalog: { name: 'Test' },
    presentation: { component: { props: ['client'], template: '<span>play</span>' } },
  }),
}))

const gameKey = 'plugin-test'
const reply = { ok: true, space: 'room', version: 1, serverTime: 10000, snapshot: {} }

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  transport.send.mockReset().mockResolvedValue(reply)
  transport.socket.emit.mockClear()
})

it('keeps guests out of the plugin and never opens a subscription', async () => {
  const wrapper = mount(PersistentGame, { props: { gameKey, guest: true } })
  await flushPromises()
  expect(wrapper.text()).toContain('注册账号')
  expect(transport.handlers.size).toBe(0)
  wrapper.unmount()
  expect(transport.send).not.toHaveBeenCalled()
  expect(socket.emit).not.toHaveBeenCalled()
})

it('coalesces invalidations during open and ignores other games', async () => {
  const wrapper = mount(PersistentGame, { props: { gameKey } })
  const refresh = transport.handlers.get('persistent:refresh')!
  refresh({ game_key: gameKey })
  refresh({ game_key: gameKey })
  await flushPromises()
  expect(transport.send.mock.calls.map(call => call[1].action)).toEqual(['open', 'sync'])
  refresh({ game_key: 'another' })
  await flushPromises()
  expect(transport.send).toHaveBeenCalledTimes(2)
  expect(wrapper.text()).toContain('play')
  wrapper.unmount()
  expect(transport.handlers.size).toBe(0)
  expect(socket.emit).toHaveBeenCalledWith('persistent:request', { game_key: gameKey, action: 'close' })
})

it('discards an earlier open after a connection change', async () => {
  let resolve!: (value: unknown) => void
  transport.send.mockImplementationOnce(() => new Promise(done => { resolve = done }))
  const wrapper = mount(PersistentGame, { props: { gameKey } })
  await flushPromises()
  transport.handlers.get('disconnect')!()
  resolve(reply)
  await flushPromises()
  expect(wrapper.text()).not.toContain('play')
  transport.handlers.get('connect')!()
  await flushPromises()
  expect(wrapper.text()).toContain('play')
  wrapper.unmount()
})
