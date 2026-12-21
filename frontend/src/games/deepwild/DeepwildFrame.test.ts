import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { useArcadeStore } from '../../stores/arcade'
import type { ArcadeSnapshot } from '../../types/arcade'
import DeepwildFrame from './DeepwildFrame.vue'

enableAutoUnmount(afterEach)

const landed = {
  roomCode: 'TEST', gameId: 'mission', tick: 4, revision: 8, packet: 'server-world',
  save: { updatedAt: '2026-12-18T01:02:03Z', error: '', guest: false },
}
const saveButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="保存据点"]')
const saveNotice = () => document.querySelector('.save-notice')

function launch(duo: boolean) {
  const pinia = createPinia()
  const store = useArcadeStore(pinia)
  store.connected = true
  const snapshot: ArcadeSnapshot = {
    gameId: 'mission', roomCode: 'TEST', gameKey: 'deepwild', phase: 'playing', revision: 7,
    gameName: '深境纪元', options: {}, hostId: 'p1', requiredPlayers: 2, roundNumber: 1,
    self: { id: 'p1', name: '我', seat: 0 },
    players: [
      { id: 'p1', name: '我', seat: 0, connected: true, isHost: true },
      { id: 'p2', name: '同伴', seat: 1, connected: true, isHost: false },
    ],
    actions: {
      canStart: false, canRestart: false, canAct: true, canKickPlayers: false, canDissolve: false,
      canEditRules: false, canRequestUndo: false, canRequestDraw: false, canResolveRequest: false,
    },
    rematchReadyPlayerIds: [], request: null, chat: { maxLength: 120, messages: [] },
    winner: null, winnerPlayerIds: [], winReason: null,
    game: { tick: 3, seat: 0, packet: 'checkpoint' },
  }
  store.snapshot = snapshot
  const submit = vi.spyOn(store, 'rapidAction').mockResolvedValue(true)
  const wrapper = mount(DeepwildFrame, {
    props: duo ? { snapshot } : { accountId: 'guest:12' },
    global: { plugins: [pinia] },
  })
  const iframe = document.querySelector('iframe')!
  const child = iframe.contentWindow!
  const post = vi.spyOn(child, 'postMessage').mockImplementation(() => {})
  function send(type: string, origin = location.origin, source = child) {
    window.dispatchEvent(new MessageEvent('message', {
      origin, source, data: { source: 'deepwild', type, action: { type: 'pick', look: 2 } },
    }))
  }
  return { wrapper, iframe, child, send, post, submit, store, snapshot }
}

describe('Deepwild hall scene', () => {
  it.each([false, true])('removes the slow loading overlay on a late ready message (duo %s)', async duo => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const { send, iframe } = launch(duo)
      await vi.advanceTimersByTimeAsync(21000)
      expect(document.querySelector('.flight-loading button')).not.toBeNull()
      send('ready')
      await flushPromises()
      expect(document.querySelector('.flight-loading')).toBeNull()
      expect(document.querySelector('iframe')).toBe(iframe)
      send('failed')
      await flushPromises()
      expect(document.querySelector('.flight-loading')?.textContent).toContain('载入失败')
    } finally {
      vi.useRealTimers()
    }
  })

  it('saves solo against the selected account and never uses the current multiplayer seat', () => {
    const { wrapper, iframe, child, post, send, submit } = launch(false)
    const save = vi.fn().mockReturnValue(true)
    Object.assign(child, { DeepwildHall: { save } })
    expect(iframe.src).toContain('#mode=solo&slot=guest%3A12')
    expect(saveButton()).toBeNull()
    send('ready')
    send('command')
    send('close')
    expect(save).toHaveBeenCalled()
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(submit).not.toHaveBeenCalled()
    expect(post.mock.calls.map(([data]) => data.type)).toEqual(['theme'])
  })

  it('only offers a server save after landing and waits for acknowledgement without uploading the world', async () => {
    const { send, store, submit } = launch(true)
    send('ready')
    await flushPromises()
    expect(saveButton()).toBeNull()
    store.realtimeFrame = landed
    await flushPromises()
    const button = saveButton()!
    expect(button.textContent).toContain('上次')

    let acknowledge!: (success: boolean) => void
    submit.mockReturnValueOnce(new Promise<boolean>(resolve => { acknowledge = resolve }))
    button.click()
    await flushPromises()
    expect(button.disabled).toBe(true)
    expect(button.textContent).toContain('保存中')
    expect(saveNotice()).toBeNull()
    button.click()
    expect(submit.mock.calls).toEqual([['save']])

    acknowledge(true)
    await flushPromises()
    expect(button.disabled).toBe(false)
    expect(saveNotice()?.textContent).toContain('据点已保存')
  })

  it('reports failed saves even after an earlier success and prevents offline or stale room saves', async () => {
    const { send, store, submit, snapshot } = launch(true)
    store.realtimeFrame = landed
    send('ready')
    await flushPromises()
    const button = saveButton()!
    button.click()
    await flushPromises()
    expect(saveNotice()?.textContent).toContain('据点已保存')

    submit.mockResolvedValueOnce(false)
    store.error = '存档已更新，本次未覆盖'
    button.click()
    await flushPromises()
    expect(saveNotice()?.textContent).toBe(store.error)
    expect(saveNotice()?.classList.contains('problem')).toBe(true)
    expect(button.disabled).toBe(false)
    store.connected = false
    await flushPromises()
    expect(button.disabled).toBe(true)
    button.click()
    store.connected = true
    store.snapshot = { ...snapshot, gameId: 'another' }
    await flushPromises()
    button.click()
    expect(submit).toHaveBeenCalledTimes(2)
  })

  it('shows a failed autosave from a room snapshot without presenting it as a fresh save', async () => {
    const { send, snapshot, wrapper } = launch(true)
    send('ready')
    const save = { ...landed.save, guest: true, error: '据点保存失败，请稍后重试' }
    await wrapper.setProps({ snapshot: { ...snapshot, game: { ...snapshot.game, save } } })
    expect(saveNotice()?.textContent).toBe(save.error)
    expect(saveButton()?.title).toContain('游客')
    expect(saveButton()?.textContent).not.toContain('上次')
  })

  it('only accepts the active room frame and forwards orders from its own scene', async () => {
    const { iframe, send, submit, post, store, snapshot, wrapper } = launch(true)
    expect(iframe.src).toMatch(/#mode=duo$/)
    send('ready')
    expect(post).toHaveBeenLastCalledWith(
      { type: 'frame', frame: snapshot.game, source: 'game-hall' }, location.origin,
    )
    send('command', 'https://example.org')
    send('command', location.origin, window)
    expect(submit).not.toHaveBeenCalled()
    send('command')
    expect(submit).toHaveBeenCalledWith('command', { type: 'pick', look: 2 })
    post.mockClear()

    const next = { roomCode: 'TEST', gameId: 'mission', tick: 4, revision: 8 }
    store.realtimeFrame = { ...next, gameId: 'previous' }
    await flushPromises()
    expect(post).not.toHaveBeenCalled()
    store.realtimeFrame = next
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith(
      { type: 'frame', frame: next, source: 'game-hall' }, location.origin,
    )
    const disconnected = { ...snapshot.game, online: [true, false], tick: 4 }
    await wrapper.setProps({ snapshot: { ...snapshot, revision: 9, game: disconnected } })
    expect(post).toHaveBeenLastCalledWith(
      { type: 'frame', frame: disconnected, source: 'game-hall' }, location.origin,
    )
    store.snapshot = { ...snapshot, gameId: 'another' }
    send('command')
    expect(submit).toHaveBeenCalledTimes(1)
  })
})
