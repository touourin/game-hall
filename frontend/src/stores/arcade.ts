import { computed, onScopeDispose, ref } from 'vue'
import { defineStore } from 'pinia'
import { emitWithAck, socket, type AckResponse } from '../socket'
import {
  ARCADE_SESSION_KEY,
  clearArcadeSession,
  readArcadeSession,
  writeArcadeSession,
  type ArcadeSessionBookmark,
} from './arcadeSession'
import type {
  ArcadeGameKey,
  ArcadeGameRequestKind,
  ArcadeLobbyRoom,
  ArcadeMembership,
  ArcadeMembershipTarget,
  ArcadeRealtimeFrame,
  ArcadeRoomSwitch,
  ArcadeSnapshot,
  ArcadeSpectatorFrame,
} from '../types/arcade'

interface RoomClosurePayload {
  membershipVersion?: number
  playerId?: string
  spectatorId?: string
  roomCode?: string
  message?: string
  silent?: boolean
}

export const useArcadeStore = defineStore('arcade', () => {
  const snapshot = ref<ArcadeSnapshot | null>(null)
  const realtimeFrame = ref<ArcadeRealtimeFrame | null>(null)
  const spectatorFrame = ref<ArcadeSpectatorFrame | null>(null)
  const availableRooms = ref<ArcadeLobbyRoom[]>([])
  const connected = ref(false)
  const busy = ref(false)
  const error = ref<string | null>(null)
  const session = ref<ArcadeSessionBookmark | null>(readArcadeSession())
  const membership = ref<ArcadeMembership | null>(null)
  const membershipStatus = ref<'unknown' | 'syncing' | 'ready' | 'error'>('unknown')
  const entryState = ref<'idle' | 'loading' | 'error'>('idle')
  const entryError = ref<string | null>(null)
  const closedRoomCode = ref<string | null>(null)
  const disposeCallbacks: Array<() => void> = []
  onScopeDispose(() => {
    resetConnection()
    disposeCallbacks.forEach(dispose => dispose())
  })
  let watchBookmark = session.value?.mode === 'spectator' ? session.value : null
  let initialized = false
  let epoch = 0 // Changes when a connection/account can no longer accept replies.
  let viewGeneration = 0 // Changes when the user abandons a room-view request.
  const membershipVersion = ref(-1)
  let pendingRequests = 0
  let viewing: { roomCode: string; playerId?: string; spectatorId?: string } | null = null
  let syncTask: Promise<boolean> | null = null
  let entryTask: Promise<boolean> | null = null

  const activeGame = computed(() => (
    membership.value?.gameKey ?? session.value?.gameKey ?? snapshot.value?.gameKey ?? null
  ))
  const activeRoomCode = computed(() => (
    membership.value?.roomCode ?? session.value?.roomCode ?? snapshot.value?.roomCode ?? null
  ))
  const isSpectating = computed(() => (
    membership.value?.mode === 'spectator'
    || snapshot.value?.viewer?.mode === 'spectator'
    || session.value?.mode === 'spectator'
  ))
  const canEnter = computed(() => (
    connected.value && membershipStatus.value === 'ready'
    && !busy.value && entryState.value !== 'loading'
  ))
  const switchTarget = computed<ArcadeRoomSwitch | null>(() => {
    const member = membership.value
    if (!member?.gameId || (!member.playerId && !member.spectatorId) || membershipVersion.value < 0) return null
    return {
      room_code: member.roomCode,
      game_id: member.gameId,
      ...(member.mode === 'player' ? { player_id: member.playerId } : { spectator_id: member.spectatorId }),
      round_number: member.roundNumber,
      membership_version: membershipVersion.value,
      abandon: member.mode === 'player' && member.isActive,
    }
  })

  function clearView() {
    snapshot.value = null
    realtimeFrame.value = null
    spectatorFrame.value = null
  }

  function resetView() {
    viewGeneration += 1
    entryTask = null
    viewing = null
    entryState.value = 'idle'
    entryError.value = null
    clearView()
  }

  function resetConnection() {
    epoch += 1
    pendingRequests = 0
    busy.value = false
    syncTask = null
    membershipVersion.value = -1
    membershipStatus.value = 'unknown'
    resetView()
  }

  function listen<T>(event: string, handler: (payload: T) => void) {
    socket.on(event, handler)
    disposeCallbacks.push(() => socket.off(event, handler))
  }

  function receiveSnapshot(next: ArcadeSnapshot) {
    const target = viewing
    if (!target || target.roomCode !== next.roomCode) return
    if (target.playerId && next.self.id !== target.playerId) return
    if (target.spectatorId && next.viewer?.id !== target.spectatorId) return
    if (snapshot.value?.roomCode === next.roomCode && next.revision < snapshot.value.revision) return
    if (snapshot.value?.roomCode !== next.roomCode || snapshot.value.gameId !== next.gameId || next.phase !== 'playing') {
      realtimeFrame.value = null
      spectatorFrame.value = null
    }
    snapshot.value = next
  }

  function applyMembership(response: AckResponse) {
    if (response.membership === undefined) return
    const version = response.membershipVersion ?? 0
    if (version < membershipVersion.value) return
    membershipVersion.value = version
    membership.value = response.membership
    membershipStatus.value = 'ready'
    const next = response.membership
    if (!next) {
      viewing = null
      clearView()
      clearSession()
      return
    }
    if (viewing && (
      viewing.roomCode !== next.roomCode
      || (viewing.playerId && viewing.playerId !== next.playerId)
      || (viewing.spectatorId && viewing.spectatorId !== next.spectatorId)
    )) {
      viewing = null
      clearView()
    }
    saveSession({
      gameKey: next.gameKey,
      roomCode: next.roomCode,
      mode: next.mode,
      playerId: next.playerId,
      spectatorId: next.spectatorId,
      targetPlayerId: next.targetPlayerId,
    })
  }

  function init() {
    if (initialized) return
    initialized = true
    connected.value = socket.connected
    listen('connect', async () => {
      resetConnection()
      connected.value = true
      error.value = null
      await syncActiveRoom()
    })
    listen('disconnect', () => {
      resetConnection()
      connected.value = false
    })
    listen('connect_error', () => {
      connected.value = false
      membershipStatus.value = 'error'
      error.value = '暂时连接不到游戏服务器'
    })
    listen('arcade:membership', (response: AckResponse) => {
      if (connected.value) applyMembership(response)
    })
    listen('arcade:lobby', (rooms: ArcadeLobbyRoom[]) => { availableRooms.value = rooms })
    listen('arcade:snapshot', receiveSnapshot)
    listen('arcade:frame', (next: ArcadeRealtimeFrame) => {
      if (snapshot.value?.roomCode !== next.roomCode || snapshot.value.gameId !== next.gameId) return
      if (!realtimeFrame.value || next.tick >= realtimeFrame.value.tick) realtimeFrame.value = next
    })
    listen('arcade:spectator:frame', (next: ArcadeSpectatorFrame) => {
      const current = snapshot.value
      if (
        !current || current.viewer?.mode !== 'spectator'
        || current.roomCode !== next.roomCode || current.gameKey !== next.gameKey
        || current.gameId !== next.gameId || current.roundNumber !== next.roundNumber || current.self.id !== next.targetPlayerId
      ) return
      if (
        !spectatorFrame.value || spectatorFrame.value.roundNumber !== next.roundNumber
        || next.sequence >= spectatorFrame.value.sequence
      ) spectatorFrame.value = next
    })
    listen('arcade:kicked', (payload: RoomClosurePayload) => handleRoomClosure(payload, '你已被移出房间'))
    listen('arcade:closed', (payload: RoomClosurePayload) => handleRoomClosure(payload, '房间已经解散'))
    listen('arcade:left', (payload: RoomClosurePayload) => handleRoomClosure(payload, '你已退出房间'))
    listen('arcade:watch:ended', (payload: RoomClosurePayload) => handleRoomClosure(payload, '观战已经结束'))
    const refresh = () => {
      if (connected.value && document.visibilityState !== 'hidden') void syncActiveRoom()
    }
    const onStorage = (event: StorageEvent) => { if (event.key === ARCADE_SESSION_KEY) refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('storage', onStorage)
    disposeCallbacks.push(() => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('storage', onStorage)
    })
    if (socket.connected) void syncActiveRoom()
  }

  async function perform(
    event: string,
    payload: Record<string, unknown> = {},
  ): Promise<AckResponse | null> {
    const currentEpoch = epoch
    const generation = viewGeneration
    if (initialized && !connected.value) {
      error.value = '网络尚未连接，请连接后重试'
      return null
    }
    pendingRequests += 1
    busy.value = true
    error.value = null
    try {
      const canRetryCreate = () => event === 'arcade:create' && currentEpoch === epoch
        && generation === viewGeneration && connected.value
      let response: AckResponse
      try {
        response = await emitWithAck(event, payload)
      } catch (failure) {
        if (!canRetryCreate()) throw failure
        // Reuse the exact request ID, including the original switch consent.
        response = await emitWithAck(event, payload)
      }
      if (response.errorCode === 'ENTRY_COMMITTED' && canRetryCreate()) {
        response = await emitWithAck(event, payload)
      }
      if (currentEpoch !== epoch) return null
      if (!response.ok) {
        if (response.activeRoom || response.errorCode === 'ROOM_CHANGED') await syncActiveRoom()
        if (currentEpoch === epoch) error.value = response.error ?? '操作没有成功'
        return null
      }
      return response
    } catch (caught) {
      if (currentEpoch === epoch) error.value = caught instanceof Error ? caught.message : '网络连接异常'
      return null
    } finally {
      if (currentEpoch === epoch) {
        pendingRequests = Math.max(0, pendingRequests - 1)
        busy.value = pendingRequests > 0
      }
    }
  }

  function syncActiveRoom(): Promise<boolean> {
    if (syncTask) return syncTask
    if (initialized && !connected.value) {
      membershipStatus.value = 'error'
      return Promise.resolve(false)
    }
    const currentEpoch = epoch
    membershipStatus.value = 'syncing'
    const task = (async () => {
      try {
        const response = await emitWithAck('arcade:membership', {})
        if (currentEpoch !== epoch) return false
        if (!response.ok || response.membership === undefined) {
          throw new Error(response.error ?? '无法确认当前房间，请重试')
        }
        applyMembership(response)
        return Boolean(membership.value)
      } catch (caught) {
        if (currentEpoch === epoch) {
          membershipStatus.value = 'error'
          error.value = caught instanceof Error ? caught.message : '无法确认当前房间，请重试'
        }
        return false
      } finally {
        if (currentEpoch === epoch) syncTask = null
      }
    })()
    syncTask = task
    return task
  }

  function enter(
    event: string,
    payload: Record<string, unknown>,
    gameKey: ArcadeGameKey,
    roomCode?: string,
  ): Promise<boolean> {
    if (entryTask) return entryTask
    resetView()
    const currentEpoch = epoch
    const generation = viewGeneration
    const isCurrent = () => currentEpoch === epoch && generation === viewGeneration
    entryState.value = 'loading'
    closedRoomCode.value = null
    const task = (async () => {
      let response = await perform(event, payload)
      if (!isCurrent()) return false
      if (!response) {
        const originalError = error.value
        await syncActiveRoom()
        if (!isCurrent()) return false
        // A lost acknowledgement must not turn an accepted join into a second seat.
        if (roomCode && membership.value?.roomCode === roomCode
          && membership.value.gameKey === gameKey && membership.value.mode === 'player') {
          response = await perform('arcade:active', { room_code: roomCode, player_id: membership.value.playerId })
        }
        if (!isCurrent()) return false
        if (!response) error.value = originalError ?? error.value
      }
      if (response) applyMembership(response)
      const next = response?.snapshot
      if (!response || !next || next.gameKey !== gameKey || (roomCode && next.roomCode !== roomCode)) {
        entryState.value = 'error'
        entryError.value = error.value ?? '房间画面未能加载，请重试；也可以在这里退出房间。'
        return false
      }
      if (
        response.membershipVersion !== undefined && response.membershipVersion < membershipVersion.value
        && (membership.value?.roomCode !== next.roomCode || membership.value.playerId !== response.playerId
          || membership.value.spectatorId !== response.spectatorId)
      ) {
        entryState.value = 'error'
        entryError.value = '房间状态已经变化，请重试'
        return false
      }
      saveSession({
        gameKey: next.gameKey, roomCode: next.roomCode,
        ...(response.spectatorId
          ? { mode: 'spectator' as const, spectatorId: response.spectatorId, targetPlayerId: response.targetPlayerId }
          : { mode: 'player' as const, playerId: response.playerId }),
      })
      watchBookmark = session.value?.mode === 'spectator' ? session.value : null
      viewing = { roomCode: next.roomCode, playerId: response.playerId, spectatorId: response.spectatorId }
      receiveSnapshot(next)
      membershipStatus.value = 'ready'
      entryState.value = 'idle'
      error.value = null
      return true
    })().finally(() => {
      if (isCurrent()) entryTask = null
    })
    entryTask = task
    return task
  }

  async function createRoom(
    gameKey: ArcadeGameKey,
    options: Record<string, unknown> = {},
    roomName = '',
    switchFrom?: ArcadeRoomSwitch,
  ) {
    const normalizedRoomName = roomName.trim()
    // getRandomValues also works when players open the hall over LAN HTTP.
    const requestId = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0'),
    ).join('')
    return enter('arcade:create', {
      game_key: gameKey,
      options,
      request_id: requestId,
      ...(normalizedRoomName ? { room_name: normalizedRoomName } : {}),
      ...(switchFrom ? { switch_from: switchFrom } : {}),
    }, gameKey)
  }

  async function joinRoom(gameKey: ArcadeGameKey, roomCode: string, switchFrom?: ArcadeRoomSwitch) {
    const code = roomCode.trim().toUpperCase()
    return enter('arcade:join', {
      game_key: gameKey, room_code: code,
      ...(switchFrom ? { switch_from: switchFrom } : {}),
    }, gameKey, code)
  }

  async function inspectWatchRoom(gameKey: ArcadeGameKey, roomCode: string): Promise<ArcadeLobbyRoom | null> {
    const response = await perform('arcade:watch:inspect', { game_key: gameKey, room_code: roomCode.trim().toUpperCase() })
    return response?.room ?? null
  }

  async function watchRoom(
    gameKey: ArcadeGameKey, roomCode: string, targetPlayerId: string, switchFrom?: ArcadeRoomSwitch,
  ): Promise<boolean> {
    const code = roomCode.trim().toUpperCase()
    return enter('arcade:watch', {
      game_key: gameKey, room_code: code, target_id: targetPlayerId,
      ...(switchFrom ? { switch_from: switchFrom } : {}),
    }, gameKey, code)
  }

  function exitTarget(): ArcadeMembershipTarget | null {
    const member = membership.value
    if (!member) return null
    return {
      room_code: member.roomCode, game_id: member.gameId,
      player_id: member.playerId, spectator_id: member.spectatorId,
      round_number: member.roundNumber,
    }
  }

  // Commands always belong to the board the player is seeing. A newer
  // account-level membership notification must never retarget a board action.
  function playerTarget() {
    const current = snapshot.value
    if (!current?.gameId || current.viewer?.mode === 'spectator') return null
    return {
      room_code: current.roomCode, game_id: current.gameId,
      player_id: current.self.id, round_number: current.roundNumber,
    }
  }

  function roomCommand(event: string, data: Record<string, unknown> = {}) {
    const target = playerTarget()
    return target ? perform(event, { ...target, ...data }) : null
  }

  async function leaveWatch(target = exitTarget()): Promise<boolean> {
    watchBookmark = null
    return exitRoom('arcade:unwatch', target)
  }

  async function detachRoom() {
    const currentEpoch = epoch
    const pending = entryTask
    watchBookmark = null
    resetView()
    const generation = viewGeneration
    if (!connected.value) return true
    if (pending) {
      await pending
      if (currentEpoch !== epoch || generation !== viewGeneration) return false
      await syncActiveRoom()
    }
    const target = exitTarget()
    if (!target || currentEpoch !== epoch || generation !== viewGeneration) return false
    const response = await perform('arcade:detach', { ...target })
    if (currentEpoch === epoch && response) await syncActiveRoom()
    return Boolean(response)
  }

  async function exitRoom(event: string, target: ArcadeMembershipTarget | null) {
    const currentEpoch = epoch
    if (!target) {
      await syncActiveRoom()
      return membershipStatus.value === 'ready' && !membership.value
    }
    const response = await perform(event, { ...target })
    if (currentEpoch !== epoch) return false
    if (!response) {
      const originalError = error.value
      await syncActiveRoom()
      if (membershipStatus.value === 'ready' && !membership.value) return true
      error.value = originalError ?? error.value
      return false
    }
    const current = exitTarget()
    if (current?.room_code === target.room_code
      && (!target.player_id || current.player_id === target.player_id)
      && (!target.spectator_id || current.spectator_id === target.spectator_id)
      && current.game_id === target.game_id
      && (target.round_number === undefined || current.round_number === target.round_number)) {
      resetView()
      membership.value = null
      watchBookmark = null
      closedRoomCode.value = target.room_code
      clearSession()
    }
    await syncActiveRoom()
    return true
  }

  async function leaveRoom(target = exitTarget()) {
    return target?.spectator_id ? leaveWatch(target) : exitRoom('arcade:leave', target)
  }

  async function abandonRoom(target = exitTarget()) {
    return target?.spectator_id ? leaveWatch(target) : exitRoom('arcade:abandon', target)
  }

  async function setReady(ready: boolean) {
    return Boolean(await roomCommand('arcade:ready', { ready }))
  }

  async function startGame() {
    if (rejectSpectatorAction()) return
    await roomCommand('arcade:start')
  }

  async function action(
    actionName: string,
    payload: Record<string, unknown> = {},
  ) {
    if (rejectSpectatorAction()) return
    await roomCommand('arcade:action', { action: actionName, payload })
  }

  async function actionWithResult(
    actionName: string,
    payload: Record<string, unknown> = {},
  ) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:action', { action: actionName, payload }))
  }

  async function rapidAction(
    actionName: string,
    payload: Record<string, unknown> = {},
  ): Promise<boolean> {
    if (rejectSpectatorAction()) return false
    const target = playerTarget()
    if (!target) return false
    error.value = null
    try {
      const response = await emitWithAck('arcade:action', {
        ...target,
        action: actionName,
        payload,
      })
      if (!response.ok) {
        error.value = response.error ?? '操作没有成功'
        return false
      }
      return true
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : '网络连接异常'
      return false
    }
  }

  async function realtimeInput(
    sequence: number,
    inputMask: number,
  ): Promise<boolean> {
    if (rejectSpectatorAction()) return false
    const target = playerTarget()
    if (!target) return false
    try {
      const response = await emitWithAck('arcade:input', {
        ...target,
        sequence,
        input_mask: inputMask,
      })
      if (!response.ok) {
        error.value = response.error ?? '实时操作没有成功'
        return false
      }
      return true
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : '网络连接异常'
      return false
    }
  }

  function publishSpectatorFrame(
    sequence: number,
    state: Record<string, unknown>,
  ): boolean {
    const current = snapshot.value
    if (
      !current
      || current.viewer?.mode === 'spectator'
      || current.phase !== 'playing'
      || !current.spectators?.some(
        spectator => spectator.targetPlayerId === current.self.id,
      )
    ) return false
    const target = playerTarget()
    if (!target) return false
    socket.emit('arcade:spectator:frame', { ...target, sequence, state })
    return true
  }

  async function restartGame() {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:restart'))
  }

  async function kickPlayer(playerId: string) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:kick', { target_id: playerId }))
  }

  async function dissolveRoom() {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:dissolve'))
  }

  async function sendChat(content: string) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:chat', { content }))
  }

  async function requestGameAction(kind: ArcadeGameRequestKind) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:request', { kind }))
  }

  async function resolveGameRequest(accept: boolean) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:request:resolve', { accept }))
  }

  async function updateRules(options: Record<string, unknown>) {
    if (rejectSpectatorAction()) return false
    return Boolean(await roomCommand('arcade:rules:update', { options }))
  }

  async function returnToRoom() {
    if (snapshot.value && viewing) return true
    const currentEpoch = epoch
    const generation = viewGeneration
    if (membershipStatus.value !== 'ready') await syncActiveRoom()
    if (currentEpoch !== epoch || generation !== viewGeneration) return false
    const current = membership.value ?? session.value
    if (!current || membershipStatus.value !== 'ready') return false
    if (current.mode === 'spectator' && current.targetPlayerId) {
      return watchRoom(current.gameKey, current.roomCode, current.targetPlayerId)
    }
    return enter('arcade:active', {
      room_code: current.roomCode, player_id: current.playerId,
    }, current.gameKey, current.roomCode)
  }

  async function restoreRoute(gameKey: ArcadeGameKey, roomCode: string) {
    if (entryState.value !== 'idle' || membershipStatus.value !== 'ready') return false
    if (activeGame.value === gameKey && activeRoomCode.value === roomCode) return returnToRoom()
    if (!membership.value && watchBookmark?.gameKey === gameKey
      && watchBookmark.roomCode === roomCode && watchBookmark.targetPlayerId) {
      return watchRoom(gameKey, roomCode, watchBookmark.targetPlayerId)
    }
    return false
  }

  function saveSession(next: ArcadeSessionBookmark) {
    session.value = writeArcadeSession(next)
  }

  function clearSession() {
    session.value = null
    clearArcadeSession()
  }

  function clearError() {
    error.value = null
  }

  function clearEntryError() {
    if (entryState.value === 'error') {
      entryState.value = 'idle'
      entryError.value = null
    }
  }

  function rejectSpectatorAction(): boolean {
    if (!isSpectating.value) return false
    error.value = '观战模式只能查看，不能参与操作'
    return true
  }

  function handleRoomClosure(
    payload: RoomClosurePayload,
    fallbackMessage: string,
  ) {
    const currentRoomCode = snapshot.value?.roomCode ?? session.value?.roomCode
    if (!currentRoomCode) return
    if (
      payload.roomCode
      && currentRoomCode
      && payload.roomCode !== currentRoomCode
    ) return
    if (payload.playerId && session.value?.playerId && payload.playerId !== session.value.playerId) return
    if (payload.spectatorId && payload.spectatorId !== session.value?.spectatorId) return
    if (payload.membershipVersion !== undefined && payload.membershipVersion < membershipVersion.value) return
    membershipVersion.value = Math.max(membershipVersion.value, payload.membershipVersion ?? -1)
    closedRoomCode.value = currentRoomCode
    resetView()
    watchBookmark = null
    membership.value = null
    clearSession()
    if (connected.value) void syncActiveRoom()
    error.value = payload.silent ? null : (payload.message ?? fallbackMessage)
  }

  function resetForLogout() {
    resetConnection()
    watchBookmark = null
    membership.value = null
    closedRoomCode.value = null
    connected.value = false
    error.value = null
    clearSession()
  }

  return {
    snapshot,
    membership,
    membershipStatus,
    entryState,
    entryError,
    closedRoomCode,
    clearEntryError,
    canEnter,
    switchTarget,
    exitTarget,
    realtimeFrame,
    spectatorFrame,
    availableRooms,
    connected,
    busy,
    error,
    activeGame,
    activeRoomCode,
    isSpectating,
    init,
    createRoom,
    joinRoom,
    inspectWatchRoom,
    watchRoom,
    leaveWatch,
    syncActiveRoom,
    detachRoom,
    leaveRoom,
    abandonRoom,
    setReady,
    startGame,
    action,
    actionWithResult,
    rapidAction,
    realtimeInput,
    publishSpectatorFrame,
    restartGame,
    kickPlayer,
    dissolveRoom,
    sendChat,
    requestGameAction,
    resolveGameRequest,
    updateRules,
    returnToRoom,
    restoreRoute,
    clearError,
    resetForLogout,
  }
})
