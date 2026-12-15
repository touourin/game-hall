// The smoke clients do not mount the Vue store. Read the server's current seat
// before each command so that another player's start/reset is visible too.
export async function emitAck(socket, event, payload = {}) {
  if (!['arcade:create', 'arcade:join', 'arcade:list', 'arcade:membership', 'arcade:active'].includes(event)) {
    const { membership } = await emitAck(socket, 'arcade:membership')
    if (!membership) throw new Error(`${event} 缺少房间座位`)
    payload = { ...roomTarget(membership), ...payload }
  }
  const response = await socket.timeout(6000).emitWithAck(event, payload)
  if (!response?.ok) throw new Error(`${event} ${response?.error ?? '操作失败'}`)
  return response
}

export function roomTarget(member) {
  return {
    room_code: member.roomCode,
    player_id: member.playerId,
    game_id: member.gameId,
    round_number: member.roundNumber,
  }
}
