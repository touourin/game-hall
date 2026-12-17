import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { useArcadeStore } from '../stores/arcade'
import CurrentRoomCard from './CurrentRoomCard.vue'

function setup(active = false) {
  const pinia = createPinia()
  const store = useArcadeStore(pinia)
  store.connected = true
  store.membershipStatus = 'ready'
  store.membership = { gameId: 'game-1', roomCode: 'MMJ4', gameKey: 'gomoku', gameName: '五子棋', roomName: '测试房间', playerId: 'p1', mode: 'player', phase: active ? 'playing' : 'lobby', roundNumber: 2, isActive: active, isSolo: false }
  const leave = vi.spyOn(store, 'leaveRoom').mockResolvedValue(true)
  const abandon = vi.spyOn(store, 'abandonRoom').mockResolvedValue(false)
  const wrapper = mount(CurrentRoomCard, { global: { plugins: [pinia] } })
  return { store, wrapper, leave, abandon }
}

beforeEach(() => { localStorage.clear(); document.body.innerHTML = '' })
afterEach(() => { document.body.innerHTML = '' })

it('lets a player return or exit while the room itself has never loaded', async () => {
  const { store, wrapper, leave } = setup()
  expect(store.snapshot).toBeNull()
  expect(wrapper.text()).toContain('等待玩家')
  await wrapper.get('.ui-button--primary').trigger('click')
  expect(wrapper.emitted('resume')).toHaveLength(1)
  await wrapper.get('.ui-button--secondary').trigger('click')
  expect(leave).toHaveBeenCalledWith({ game_id: 'game-1', room_code: 'MMJ4', player_id: 'p1', spectator_id: undefined, round_number: 2 })
  expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  wrapper.unmount()
})

it('requires confirmation in progress and retains the originally confirmed round', async () => {
  const { store, wrapper, abandon } = setup(true)
  await wrapper.get('.ui-button--secondary').trigger('click')
  expect(abandon).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('认输并退出')
  store.membership!.roundNumber = 3
  store.membership!.gameKey = 'poker'
  await wrapper.vm.$nextTick()
  expect(document.body.querySelector('.exit-room-modal')?.textContent).toContain('认输并退出')
  expect(document.body.querySelector('.exit-room-modal')?.textContent).not.toContain('退出并淘汰')
  document.body.querySelector<HTMLButtonElement>('.confirm-modal-actions .confirm')!.click()
  await flushPromises()
  expect(abandon).toHaveBeenCalledWith(expect.objectContaining({ room_code: 'MMJ4', player_id: 'p1', round_number: 2 }))
  wrapper.unmount()
})

it('closes a stale forfeit confirmation even if the new round has the same number', async () => {
  const { store, wrapper, abandon } = setup(true)
  await wrapper.get('.ui-button--secondary').trigger('click')
  expect(document.body.querySelector('.exit-room-modal')).not.toBeNull()
  store.membership!.gameId = 'game-2'
  await flushPromises()
  expect(document.body.querySelector('.exit-room-modal')).toBeNull()
  expect(abandon).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('keeps the room visible but prevents destructive actions while offline', () => {
  const { store, wrapper } = setup()
  store.connected = false
  return wrapper.vm.$nextTick().then(() => {
    expect(wrapper.text()).toContain('MMJ4')
    expect(wrapper.findAll('button').every(button => (button.element as HTMLButtonElement).disabled)).toBe(true)
    wrapper.unmount()
  })
})

it('distinguishes a retained seat in another game without changing where resume goes', async () => {
  const { store, wrapper } = setup()
  await wrapper.setProps({ entryGame: 'hanoi' })
  expect(wrapper.text()).toContain('其他游戏的房间 · 等待玩家')
  expect(wrapper.text()).toContain('五子棋')
  await wrapper.get('.ui-button--primary').trigger('click')
  expect(wrapper.emitted('resume')).toHaveLength(1)
  expect(store.activeRoomCode).toBe('MMJ4')
  await wrapper.setProps({ entryGame: 'gomoku' })
  expect(wrapper.text()).not.toContain('其他游戏')
  wrapper.unmount()
})
