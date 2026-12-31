// Run against a disposable local server. Enumerate the deployed catalog so
// enabling a new community game automatically includes it in this test.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { io } from 'socket.io-client'
import { emitAck, roomTarget } from './room-client.mjs'

const base = process.env.ARCADE_SMOKE_URL ?? 'http://127.0.0.1:10618'

async function request(path, options) {
  const response = await fetch(base + path, options)
  const data = await response.json()
  assert.ok(response.ok, data.detail)
  return data
}

async function guest(name) {
  const { token } = await request('/api/access/session', { method: 'POST' })
  const { token: accountToken } = await request('/api/auth/guest', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Game-Hall-Access': token },
    body: JSON.stringify({ player_name: name }),
  })
  return { token, accountToken }
}

async function connect(auth) {
  const socket = io(base, { auth, autoConnect: false, transports: ['websocket'], reconnection: false })
  try {
    const connected = once(socket, 'connect', { signal: AbortSignal.timeout(6000) })
    socket.connect()
    await connected
    return socket
  } catch (error) {
    socket.disconnect()
    throw error
  }
}

async function registered() {
  const { token } = await request('/api/access/session', { method: 'POST' })
  const credentials = { username: randomUUID(), password: randomUUID() }
  const login = async (register = false) => {
    const { token: accountToken } = await request('/api/auth/' + (register ? 'register' : 'login'), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Game-Hall-Access': token },
      body: JSON.stringify(register ? { ...credentials, player_name: '同事' + randomUUID().slice(0, 8) } : credentials),
    })
    return connect({ token, accountToken })
  }
  return { socket: await login(true), login }
}

async function persistent(gameKey) {
  const visitor = await connect(await guest('长期游戏游客'))
  const player = await registered()
  try {
    const denied = await visitor.timeout(6000).emitWithAck('persistent:request', { game_key: gameKey, action: 'open' })
    assert.equal(denied.errorCode, 'REGISTERED_ONLY')
    for (const socket of [visitor, player.socket]) {
      await assert.rejects(emitAck(socket, 'arcade:create', { game_key: gameKey }))
      assert.equal((await emitAck(socket, 'arcade:membership')).membership, null)
    }
    const root = new URL('../../game-hall-community-games/', import.meta.url)
    const registry = JSON.parse(await readFile(new URL('registry.json', root), 'utf8'))
    const entry = registry.plugins.find(item => item.id === gameKey)
    const { smoke } = await import(new URL(entry.path + '/tests/smoke.mjs', root))
    await smoke({ player, registered, emitAck })
    console.log('PASS', gameKey, 'registered only, independent sessions')
  } finally {
    visitor.disconnect()
    player.socket.disconnect()
  }
}

async function exercise(gameKey, index) {
  const hostAuth = await guest(`房主${index}`)
  const clients = [await connect(hostAuth)]
  try {
    let host = clients[0]
    const created = await emitAck(host, 'arcade:create', { game_key: gameKey })
    const { snapshot, roomCode } = created
    assert.equal(snapshot.roomCode, roomCode)
    assert.ok(snapshot.gameId && snapshot.minimumPlayers > 0)
    for (let seat = 1; seat < snapshot.minimumPlayers; seat++) {
      const player = await connect(await guest(`玩家${index}号${seat}`))
      clients.push(player)
      const joined = await emitAck(player, 'arcade:join', { game_key: gameKey, room_code: roomCode })
      assert.equal(joined.snapshot.roomCode, roomCode)
    }
    if (clients.length > 1) {
      await assert.rejects(emitAck(host, 'arcade:start'), /准备/)
      for (const player of clients.slice(1)) await emitAck(player, 'arcade:ready', { ready: true })
      await emitAck(clients[1], 'arcade:detach')
      await assert.rejects(emitAck(host, 'arcade:start'), /准备/)
      const restored = await emitAck(clients[1], 'arcade:active')
      assert.equal(restored.snapshot.players.find(p => p.id === restored.playerId).ready, false)
      await emitAck(clients[1], 'arcade:ready', { ready: true })
    }

    await emitAck(host, 'arcade:start')
    const before = (await emitAck(host, 'arcade:membership')).membership
    assert.ok(before.isActive && before.gameId !== snapshot.gameId)
    host.disconnect()
    host = clients[0] = await connect(hostAuth)
    const resumed = await emitAck(host, 'arcade:active', { room_code: roomCode, player_id: created.playerId })
    assert.equal(resumed.snapshot.gameId, before.gameId)
    assert.equal(resumed.snapshot.self.id, created.playerId)
    await emitAck(host, 'arcade:detach')
    const { membership, membershipVersion } = await emitAck(host, 'arcade:membership')
    const previous = roomTarget(membership)
    const nextGame = gameKey === 'go' ? 'gomoku' : 'go'
    const move = {
      game_key: nextGame, request_id: `switch-${index}`,
      switch_from: { ...previous, membership_version: membershipVersion, abandon: true },
    }
    const next = await emitAck(host, 'arcade:create', move)
    assert.equal(next.snapshot.phase, 'lobby')
    assert.notEqual(next.roomCode, roomCode)
    assert.equal((await emitAck(host, 'arcade:create', move)).playerId, next.playerId)
    const late = await host.timeout(6000).emitWithAck('arcade:dissolve', previous)
    assert.equal(late.errorCode, 'ROOM_CHANGED')
    await emitAck(host, 'arcade:leave')
    assert.equal((await emitAck(host, 'arcade:membership')).membership, null)
    console.log('PASS', gameKey, clients.length)
  } finally {
    for (const client of clients) client.disconnect()
  }
}

const { token, accountToken } = await guest('目录测试')
const { games } = await request('/api/games', {
  headers: { 'X-Game-Hall-Access': token, Authorization: `Bearer ${accountToken}` },
})
assert.ok(games.length > 0)
const failures = []
for (const [index, game] of games.entries()) {
  try {
    if (game.launchMode === 'persistent') await persistent(game.key)
    else await exercise(game.key, index)
  } catch (error) {
    failures.push(game.key)
    console.error('FAIL', game.key, error)
  }
}
console.log(JSON.stringify({ games: games.length, passed: games.length - failures.length, failures }))
if (failures.length) process.exitCode = 1
