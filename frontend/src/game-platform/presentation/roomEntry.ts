import type { ArcadeLobbyRoom } from '../../types/arcade'

type Viewer = { guest?: boolean; playerRoomCode?: string | null }

const entries = {
  resume: { label: '返回', status: '我的房间', disabled: false },
  join: { label: '加入', status: '待加入', disabled: false },
  watch: { label: '观战', status: '进行中 · 可观战', disabled: false },
  login: { label: '需登录', status: '需登录', disabled: true },
  full: { label: '已满员', status: '已满员', disabled: true },
  playing: { label: '进行中', status: '进行中', disabled: true },
  finished: { label: '已结束', status: '已结束', disabled: true },
} as const

/** Returning to an existing seat does not consume a new slot. */
export function roomEntry(room: ArcadeLobbyRoom, viewer: Viewer) {
  if (room.roomCode === viewer.playerRoomCode) return entries.resume
  if (viewer.guest && room.allowsGuests === false) return entries.login
  if (room.phase === 'finished') return entries.finished
  if (room.watchable) return entries.watch
  if (room.phase && room.phase !== 'lobby') return entries.playing
  return room.playerCount >= room.maxPlayers ? entries.full : entries.join
}
