import type { ArcadeGameKey } from '../types/arcade'

export interface ArcadeSessionBookmark {
  gameKey: ArcadeGameKey
  roomCode: string
  mode?: 'player' | 'spectator'
  playerId?: string
  spectatorId?: string
  targetPlayerId?: string
}

export const ARCADE_SESSION_KEY = 'game-hall:arcade-session'
const LEGACY_SESSION_KEYS = ['gamehall:arcade-session', 'avalon:current-session']

export function readArcadeSession(): ArcadeSessionBookmark | null {
  try {
    for (const key of [ARCADE_SESSION_KEY, ...LEGACY_SESSION_KEYS]) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const saved = JSON.parse(raw) as ArcadeSessionBookmark | null
      if (!saved || typeof saved.roomCode !== 'string' || !saved.roomCode) continue
      const gameKey = key === 'avalon:current-session' ? 'avalon' : saved.gameKey
      if (typeof gameKey !== 'string' || !gameKey) continue
      return writeArcadeSession({ ...saved, gameKey })
    }
  } catch {
    // An unavailable or damaged bookmark never overrides server membership.
  }
  return null
}

export function writeArcadeSession(next: ArcadeSessionBookmark): ArcadeSessionBookmark {
  // Every tab writes the same canonical bookmark. Per-tab resume tokens and
  // property ordering otherwise cause storage events to bounce indefinitely.
  const bookmark: ArcadeSessionBookmark = {
    gameKey: next.gameKey,
    roomCode: next.roomCode,
    mode: next.mode === 'spectator' ? 'spectator' : 'player',
    ...(typeof next.playerId === 'string' ? { playerId: next.playerId } : {}),
    ...(typeof next.spectatorId === 'string' ? { spectatorId: next.spectatorId } : {}),
    ...(typeof next.targetPlayerId === 'string' ? { targetPlayerId: next.targetPlayerId } : {}),
  }
  try {
    const serialized = JSON.stringify(bookmark)
    if (localStorage.getItem(ARCADE_SESSION_KEY) !== serialized) {
      localStorage.setItem(ARCADE_SESSION_KEY, serialized)
    }
    for (const key of LEGACY_SESSION_KEYS) localStorage.removeItem(key)
  } catch {
    // Recovery still works in memory when browser storage is unavailable.
  }
  return bookmark
}

export function clearArcadeSession(): void {
  try {
    for (const key of [ARCADE_SESSION_KEY, ...LEGACY_SESSION_KEYS]) {
      localStorage.removeItem(key)
    }
  } catch {
    // A failed storage write must not prevent the account from leaving a room.
  }
}
