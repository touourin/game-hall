import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ArcadeGameKey, ArcadeMembership, ArcadeSnapshot, ArcadeRealtimeFrame, ArcadeSpectatorFrame } from '../types/arcade'
import type { AckResponse } from '../socket'

const mocks = vi.hoisted(() => ({
  emitWithAck: vi.fn(),
  socket: { connected: false, emit: vi.fn(), on: vi.fn(), off: vi.fn() },
}))
vi.mock('../socket', () => mocks)
import { useArcadeStore } from './arcade'

const key = 'game-hall:arcade-session'
function member(code = 'MMJ4', playerId = 'p1', gameKey: ArcadeGameKey = 'gomoku'): ArcadeMembership {
  return { gameId: `game-${code}`, roomCode: code, playerId, gameKey, gameName: '五子棋', roomName: '甲的房间', mode: 'player', phase: 'lobby', roundNumber: 0, isActive: false, isSolo: false }
}
function entry(current = member(), version = 1): AckResponse {
  return {
    ok: true, roomCode: current.roomCode, playerId: current.playerId, gameKey: current.gameKey,
    spectatorId: current.spectatorId, targetPlayerId: current.targetPlayerId,
    membership: current, membershipVersion: version,
    snapshot: { gameId: current.gameId, roomCode: current.roomCode, gameKey: current.gameKey, phase: current.phase, revision: 1, roundNumber: current.roundNumber, self: { id: current.playerId ?? current.targetPlayerId }, viewer: { id: current.spectatorId ?? current.playerId, mode: current.mode } } as ArcadeSnapshot,
  }
}
function handler<T = unknown>(event: string): (value?: T) => Promise<void> {
  return mocks.socket.on.mock.calls.find(([name]) => name === event)?.[1]
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
  vi.resetAllMocks()
  mocks.socket.connected = false
  mocks.emitWithAck.mockResolvedValue({ ok: true, membership: null, membershipVersion: 1 })
})
afterEach(() => useArcadeStore().$dispose())

describe('account room lifecycle', () => {
  it.each(['gamehall:arcade-session', 'avalon:current-session'])('migrates %s without losing the recovery bookmark', legacy => {
    localStorage.setItem(legacy, JSON.stringify({ gameKey: 'avalon', roomCode: 'TEST', playerId: 'p1', resumeToken: 'old-token' }))
    expect(useArcadeStore().activeRoomCode).toBe('TEST')
    expect(localStorage.getItem(legacy)).toBeNull()
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ gameKey: 'avalon', roomCode: 'TEST' })
  })

  it('connects by querying occupancy without entering or changing the page', async () => {
    mocks.emitWithAck.mockResolvedValue({ ok: true, membership: member(), membershipVersion: 1 })
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    expect(mocks.emitWithAck).toHaveBeenCalledExactlyOnceWith('arcade:membership', {})
    expect(store.activeRoomCode).toBe('MMJ4')
    expect(store.snapshot).toBeNull()
    expect(store.membershipStatus).toBe('ready')
  })

  it('clears an expired seat and ignores a delayed update from its recovery period', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const update = handler<AckResponse>('arcade:membership')
    const saved = { ...member(), offlineExpiresAt: '2026-08-01T12:34:56Z' }
    await update({ ok: true, membership: saved, membershipVersion: 2 })
    expect(store.activeRoomCode).toBe(saved.roomCode)
    expect(localStorage.getItem(key)).toContain(saved.roomCode)
    await update({ ok: true, membership: null, membershipVersion: 3 })
    await update({ ok: true, membership: saved, membershipVersion: 2 })
    expect(store.activeRoomCode).toBeNull()
    expect(store.switchTarget).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
    expect(store.canEnter).toBe(true)
  })

  it('also synchronizes when initialized on an already connected socket', async () => {
    mocks.socket.connected = true
    const store = useArcadeStore()
    store.init()
    await flushPromises()
    expect(mocks.emitWithAck).toHaveBeenCalledExactlyOnceWith('arcade:membership', {})
    expect(store.canEnter).toBe(true)
  })

  it('stores identical bookmarks across tabs even when only one received a resume token', async () => {
    const store = useArcadeStore()
    const response = { ...entry(), resumeToken: 'token-only-in-creating-tab' }
    mocks.emitWithAck.mockResolvedValue(response)
    await store.joinRoom('gomoku', 'MMJ4')
    const bookmark = localStorage.getItem(key)
    mocks.emitWithAck.mockResolvedValue({ ok: true, membership: member(), membershipVersion: 1 })
    await store.syncActiveRoom()
    expect(localStorage.getItem(key)).toBe(bookmark)
    expect(bookmark).not.toContain('token-only-in-creating-tab')
  })

  it('does not clear the saved seat when membership lookup times out', async () => {
    localStorage.setItem(key, JSON.stringify({ gameKey: 'gomoku', roomCode: 'MMJ4', playerId: 'p1' }))
    mocks.emitWithAck.mockRejectedValue(new Error('连接超时'))
    const store = useArcadeStore()
    await store.syncActiveRoom()
    expect(store.membershipStatus).toBe('error')
    expect(store.activeRoomCode).toBe('MMJ4')
    expect(store.canEnter).toBe(false)
  })

  it('clears an invalid saved seat only after the server confirms no membership', async () => {
    localStorage.setItem(key, JSON.stringify({ gameKey: 'gomoku', roomCode: 'MMJ4' }))
    const store = useArcadeStore()
    await store.syncActiveRoom()
    expect(store.activeRoomCode).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('blocks entry while room status is unknown, syncing or disconnected', async () => {
    const store = useArcadeStore()
    store.connected = true
    expect(store.canEnter).toBe(false)
    const pending = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValue(pending.promise)
    const sync = store.syncActiveRoom()
    expect(store.canEnter).toBe(false)
    pending.resolve({ ok: true, membership: null, membershipVersion: 1 })
    await sync
    expect(store.canEnter).toBe(true)
    store.connected = false
    expect(store.canEnter).toBe(false)
  })

  it('joins using the acknowledged snapshot without needing a separate broadcast', async () => {
    mocks.emitWithAck.mockResolvedValue(entry())
    const store = useArcadeStore()
    expect(await store.joinRoom('gomoku', ' mmj4 ')).toBe(true)
    expect(store.snapshot?.self.id).toBe('p1')
    expect(store.entryState).toBe('idle')
    expect(mocks.emitWithAck).toHaveBeenCalledExactlyOnceWith('arcade:join', { game_key: 'gomoku', room_code: 'MMJ4' })
  })

  it('preserves custom creation rules and supplies a request identity', async () => {
    mocks.emitWithAck.mockResolvedValue(entry(member('NAME', 'p1', 'avalon')))
    expect(await useArcadeStore().createRoom('avalon', { mode: 'classic' }, '  暗流议会  ')).toBe(true)
    expect(mocks.emitWithAck).toHaveBeenCalledWith('arcade:create', { game_key: 'avalon', options: { mode: 'classic' }, room_name: '暗流议会', request_id: expect.any(String) })
  })

  it('can create over LAN HTTP without randomUUID support', async () => {
    const randomUUID = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => { throw new Error('secure context required') })
    mocks.emitWithAck.mockResolvedValue(entry())
    expect(await useArcadeStore().createRoom('gomoku')).toBe(true)
    expect(randomUUID).not.toHaveBeenCalled()
    randomUUID.mockRestore()
  })

  it('still enters when browser storage cannot be written', async () => {
    mocks.emitWithAck.mockResolvedValue(entry())
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage disabled') })
    const store = useArcadeStore()
    expect(await store.joinRoom('gomoku', 'MMJ4')).toBe(true)
    expect(store.snapshot?.roomCode).toBe('MMJ4')
    write.mockRestore()
  })

  it('coalesces double clicks into one join request', async () => {
    const pending = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValue(pending.promise)
    const store = useArcadeStore()
    const first = store.joinRoom('gomoku', 'MMJ4')
    const second = store.joinRoom('gomoku', 'MMJ4')
    expect(mocks.emitWithAck).toHaveBeenCalledTimes(1)
    pending.resolve(entry())
    expect(await first).toBe(true)
    expect(await second).toBe(true)
  })

  it('recovers an accepted join after its acknowledgement was lost', async () => {
    mocks.emitWithAck.mockRejectedValueOnce(new Error('连接超时'))
      .mockResolvedValueOnce({ ok: true, membership: member(), membershipVersion: 1 })
      .mockResolvedValueOnce(entry())
    const store = useArcadeStore()
    expect(await store.joinRoom('gomoku', 'MMJ4')).toBe(true)
    expect(store.snapshot?.roomCode).toBe('MMJ4')
    expect(mocks.emitWithAck.mock.calls.map(([event]) => event)).toEqual(['arcade:join', 'arcade:membership', 'arcade:active'])
  })

  it('uses conflict metadata to reveal the actual room instead of leaving the join screen unaware', async () => {
    mocks.emitWithAck.mockImplementation(async (event: string) => event === 'arcade:join'
      ? { ok: false, activeRoom: true, errorCode: 'ACTIVE_ROOM', error: '你已在OTHER房间中' }
      : { ok: true, membership: member('OTHER'), membershipVersion: 1 })
    const store = useArcadeStore()
    expect(await store.joinRoom('gomoku', 'MMJ4')).toBe(false)
    expect(store.activeRoomCode).toBe('OTHER')
    expect(store.entryState).toBe('error')
    expect(store.snapshot).toBeNull()
  })

  it('updates an already-open tab through account notifications without attaching it', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    handler<AckResponse>('arcade:membership')({ ok: true, membership: member(), membershipVersion: 2 })
    expect(store.activeRoomCode).toBe('MMJ4')
    expect(store.snapshot).toBeNull()
    expect(mocks.emitWithAck).toHaveBeenCalledTimes(1)
  })

  it('ignores stale query replies after a newer membership notification', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const pending = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValueOnce(pending.promise)
    const sync = store.syncActiveRoom()
    handler<AckResponse>('arcade:membership')({ ok: true, membership: member('NEW1', 'new-player'), membershipVersion: 3 })
    pending.resolve({ ok: true, membership: member(), membershipVersion: 2 })
    await sync
    expect(store.activeRoomCode).toBe('NEW1')
  })

  it('rechecks server membership on another tab storage change', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    mocks.emitWithAck.mockResolvedValue({ ok: true, membership: member(), membershipVersion: 2 })
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: '{}' }))
    await flushPromises()
    expect(store.activeRoomCode).toBe('MMJ4')
    expect(store.snapshot).toBeNull()
  })

  it('keeps a detached seat but ignores delayed room snapshots', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    mocks.emitWithAck.mockResolvedValue(entry())
    await store.joinRoom('gomoku', 'MMJ4')
    await store.detachRoom()
    handler<ArcadeSnapshot>('arcade:snapshot')(entry().snapshot)
    expect(store.snapshot).toBeNull()
    expect(store.activeRoomCode).toBe('MMJ4')
  })

  it.each(['join', 'return'])('does not reattach after leaving during %s recovery', async operation => {
    const lookup = deferred<AckResponse>()
    mocks.emitWithAck.mockImplementation(async (event: string) => {
      if (event === 'arcade:join') throw new Error('连接超时')
      if (event === 'arcade:membership') return lookup.promise
      return { ok: true }
    })
    const store = useArcadeStore()
    store.connected = true
    const entering = operation === 'join'
      ? store.joinRoom('gomoku', 'MMJ4')
      : store.returnToRoom()
    await flushPromises()
    const detaching = store.detachRoom()
    lookup.resolve({ ok: true, membership: member(), membershipVersion: 1 })
    expect(await entering).toBe(false)
    await detaching
    expect(mocks.emitWithAck.mock.calls.map(([event]) => event)).not.toContain('arcade:active')
    expect(store.snapshot).toBeNull()
    expect(store.entryState).toBe('idle')
    expect(store.activeRoomCode).toBe('MMJ4')
  })

  it('unsubscribes socket listeners and discards pending replies when disposed', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const pending = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValueOnce(pending.promise)
    const entering = store.joinRoom('gomoku', 'MMJ4')
    store.$dispose()
    for (const [event, listener] of mocks.socket.on.mock.calls) {
      expect(mocks.socket.off).toHaveBeenCalledWith(event, listener)
    }
    pending.resolve(entry())
    expect(await entering).toBe(false)
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('keeps a newer spectator seat when an earlier exit acknowledgement arrives', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const watched = {
      ...member(), mode: 'spectator' as const,
      playerId: undefined, spectatorId: 'old-watch', targetPlayerId: 'p2',
    }
    mocks.emitWithAck.mockResolvedValueOnce(entry(watched, 2))
    await store.watchRoom('gomoku', 'MMJ4', 'p2')
    const exit = deferred<AckResponse>()
    const lookup = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValueOnce(exit.promise).mockReturnValueOnce(lookup.promise)
    const leaving = store.leaveRoom()
    const current = { ok: true, membership: { ...watched, spectatorId: 'new-watch' }, membershipVersion: 4 }
    handler<AckResponse>('arcade:membership')(current)
    exit.resolve({ ok: true })
    await flushPromises()
    expect(store.membership?.spectatorId).toBe('new-watch')
    expect(store.closedRoomCode).toBeNull()
    lookup.resolve(current)
    await leaving
  })

  it('binds an exit request to the original seat and round', async () => {
    const store = useArcadeStore()
    mocks.emitWithAck.mockResolvedValueOnce(entry())
    await store.joinRoom('gomoku', 'MMJ4')
    mocks.emitWithAck.mockResolvedValueOnce({ ok: true, seatPreserved: false })
      .mockResolvedValueOnce({ ok: true, membership: null, membershipVersion: 2 })
    expect(await store.leaveRoom()).toBe(true)
    expect(mocks.emitWithAck).toHaveBeenCalledWith('arcade:leave', { game_id: 'game-MMJ4', room_code: 'MMJ4', player_id: 'p1', spectator_id: undefined, round_number: 0 })
    expect(store.activeRoomCode).toBeNull()
  })

  it('does not claim exit success when an offline seat cannot be verified', async () => {
    const store = useArcadeStore()
    mocks.emitWithAck.mockResolvedValueOnce(entry())
    await store.joinRoom('gomoku', 'MMJ4')
    store.init()
    handler('disconnect')()
    mocks.emitWithAck.mockClear()
    expect(await store.leaveRoom()).toBe(false)
    expect(store.activeRoomCode).toBe('MMJ4')
    expect(mocks.emitWithAck).not.toHaveBeenCalled()
  })

  it('ignores old-room snapshots and accepts lower revisions from a new room', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const old = entry()
    old.snapshot!.revision = 100
    mocks.emitWithAck.mockResolvedValueOnce(old)
    await store.joinRoom('gomoku', 'MMJ4')
    mocks.emitWithAck.mockResolvedValueOnce(entry(member('NEW1', 'p2'), 2))
    await store.joinRoom('gomoku', 'NEW1')
    handler<ArcadeSnapshot>('arcade:snapshot')(old.snapshot)
    expect(store.snapshot?.roomCode).toBe('NEW1')
    expect(store.snapshot?.revision).toBe(1)
  })

  it('ignores a previous membership closure in a reused room code', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    mocks.emitWithAck.mockResolvedValue(entry(member('MMJ4', 'new-seat')))
    await store.joinRoom('gomoku', 'MMJ4')
    handler('arcade:left')({ roomCode: 'MMJ4', playerId: 'old-seat', silent: true })
    expect(store.activeRoomCode).toBe('MMJ4')
  })

  it('discards a late entry acknowledgement after logout', async () => {
    const pending = deferred<AckResponse>()
    mocks.emitWithAck.mockReturnValue(pending.promise)
    const store = useArcadeStore()
    const entering = store.joinRoom('gomoku', 'MMJ4')
    store.resetForLogout()
    pending.resolve(entry())
    expect(await entering).toBe(false)
    expect(store.activeRoomCode).toBeNull()
    expect(store.snapshot).toBeNull()
  })

  it('shows a recoverable error when a successful response has no room snapshot', async () => {
    mocks.emitWithAck.mockResolvedValue({ ok: true, membership: member(), membershipVersion: 1 })
    const store = useArcadeStore()
    expect(await store.joinRoom('gomoku', 'MMJ4')).toBe(false)
    expect(store.entryError).toContain('房间画面未能加载')
    expect(store.activeRoomCode).toBe('MMJ4')
  })

  it('restores an existing spectator only when its room route is requested', async () => {
    const watch = { ...member('LOOK'), mode: 'spectator' as const, playerId: undefined, spectatorId: 's1', targetPlayerId: 'p2' }
    mocks.emitWithAck.mockResolvedValue(entry(watch))
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    expect(store.snapshot).toBeNull()
    expect(await store.restoreRoute('gomoku', 'LOOK')).toBe(true)
    expect(store.isSpectating).toBe(true)
    expect(mocks.emitWithAck).toHaveBeenLastCalledWith('arcade:watch', { game_key: 'gomoku', room_code: 'LOOK', target_id: 'p2' })
    expect(await store.actionWithResult('play')).toBe(false)
  })

  it('keeps realtime frames monotonic and clears them when a match ends', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const current = entry({ ...member('PUSH'), phase: 'playing', isActive: true })
    mocks.emitWithAck.mockResolvedValue(current)
    await store.joinRoom('gomoku', 'PUSH')
    handler<ArcadeRealtimeFrame>('arcade:frame')({ gameId: 'game-PUSH', roomCode: 'PUSH', revision: 2, tick: 12 })
    handler<ArcadeRealtimeFrame>('arcade:frame')({ roomCode: 'OTHER', revision: 3, tick: 20 })
    handler<ArcadeRealtimeFrame>('arcade:frame')({ gameId: 'game-PUSH', roomCode: 'PUSH', revision: 3, tick: 11 })
    handler<ArcadeRealtimeFrame>('arcade:frame')({ gameId: 'old', roomCode: 'PUSH', revision: 3, tick: 30 })
    expect(store.realtimeFrame?.tick).toBe(12)
    handler<ArcadeSnapshot>('arcade:snapshot')({ ...current.snapshot!, revision: 4, phase: 'finished' })
    expect(store.realtimeFrame).toBeNull()
  })

  it('reuses a create request after a lost acknowledgement and loads the committed seat', async () => {
    const store = useArcadeStore()
    store.connected = true
    mocks.emitWithAck.mockRejectedValueOnce(new Error('连接超时')).mockResolvedValueOnce(entry())
    expect(await store.createRoom('gomoku')).toBe(true)
    expect(mocks.emitWithAck.mock.calls).toHaveLength(2)
    expect(mocks.emitWithAck.mock.calls[0]).toEqual(mocks.emitWithAck.mock.calls[1])
    expect(store.snapshot?.roomCode).toBe('MMJ4')
  })

  it('scopes board commands to the visible snapshot during a membership change', async () => {
    const store = useArcadeStore()
    mocks.emitWithAck.mockResolvedValueOnce(entry())
    await store.joinRoom('gomoku', 'MMJ4')
    store.membership!.gameId = 'next-game'
    await store.setReady(true)
    await store.action('place', { row: 2 })
    await store.sendChat('你好')
    for (const [, payload] of mocks.emitWithAck.mock.calls.slice(1)) {
      expect(payload).toMatchObject({ game_id: 'game-MMJ4', room_code: 'MMJ4', player_id: 'p1' })
    }
  })

  it('keeps rapid input independent of the global busy indicator', async () => {
    const pending = deferred<AckResponse>()
    const store = useArcadeStore()
    mocks.emitWithAck.mockResolvedValueOnce(entry())
    await store.joinRoom('gomoku', 'MMJ4')
    mocks.emitWithAck.mockReturnValue(pending.promise)
    const input = store.realtimeInput(42, 24)
    expect(mocks.emitWithAck).toHaveBeenCalledWith('arcade:input', {
      room_code: 'MMJ4', game_id: 'game-MMJ4', player_id: 'p1', round_number: 0, sequence: 42, input_mask: 24,
    })
    expect(store.busy).toBe(false)
    pending.resolve({ ok: true })
    expect(await input).toBe(true)
  })

  it('publishes frames only for a player being watched and accepts the fixed target only', async () => {
    const store = useArcadeStore()
    store.init()
    await handler('connect')()
    const current = entry({ ...member('LOOK'), phase: 'playing', isActive: true })
    current.snapshot!.spectators = [{ id: 's1', name: '观众', targetPlayerId: 'p1', targetPlayerName: '甲' }]
    mocks.emitWithAck.mockResolvedValue(current)
    await store.joinRoom('gomoku', 'LOOK')
    expect(store.publishSpectatorFrame(1, { stage: 'ready' })).toBe(true)
    store.snapshot!.viewer!.mode = 'spectator'
    handler<ArcadeSpectatorFrame>('arcade:spectator:frame')({ gameId: 'game-LOOK', roomCode: 'LOOK', gameKey: 'gomoku', roundNumber: 0, targetPlayerId: 'p1', sequence: 1, state: { stage: 'ready' } })
    handler<ArcadeSpectatorFrame>('arcade:spectator:frame')({ gameId: 'game-LOOK', roomCode: 'LOOK', gameKey: 'gomoku', roundNumber: 0, targetPlayerId: 'wrong', sequence: 2, state: { stage: 'bad' } })
    expect(store.spectatorFrame?.state).toEqual({ stage: 'ready' })
    expect(store.publishSpectatorFrame(2, {})).toBe(false)
  })
})
