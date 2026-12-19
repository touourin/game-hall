export type BuiltinArcadeGameKey =
  | 'avalon'
  | 'departed_suspicion'
  | 'one_night_werewolf'
  | 'gomoku'
  | 'xiangqi'
  | 'chess'
  | 'go'
  | 'poker'
  | 'doudizhu'
  | 'junqi'
  | 'pixel_push'
  | 'deepwild'
  | 'reaction'
  | 'deep_shaft'
  | 'schulte'
  | 'critical_crossing'
  | 'minesweeper'
  | 'hanoi'
  | 'tetris'
  | 'monopoly'

export type PluginArcadeGameKey = `plugin-${string}`
export type ArcadeGameKey = BuiltinArcadeGameKey | PluginArcadeGameKey

export interface GameCatalogItem {
  key: ArcadeGameKey
  name: string
  players: string
  description: string
}

export interface ArcadeMembership {
  gameId: string
  roomCode: string
  gameKey: ArcadeGameKey
  gameName: string
  roomName: string
  phase: ArcadePhase
  roundNumber: number
  mode: 'player' | 'spectator'
  playerId?: string
  spectatorId?: string
  targetPlayerId?: string
  isActive: boolean
  isSolo: boolean
  offlineExpiresAt?: string | null
  canInviteFriends?: boolean
}

export interface ArcadeMembershipTarget {
  game_id?: string
  room_code: string
  player_id?: string
  spectator_id?: string
  round_number?: number
}

export interface ArcadeRoomSwitch extends ArcadeMembershipTarget {
  game_id: string
  round_number: number
  membership_version: number
  abandon: boolean
}

export interface ArcadeLobbyRoom {
  roomCode: string
  roomName?: string
  gameKey: ArcadeGameKey
  gameName: string
  hostName: string
  hostAvatarUrl?: string | null
  playerCount: number
  maxPlayers: number
  players?: ArcadeLobbyPlayer[]
  options: Record<string, unknown>
  allowsGuests?: boolean
  statsEligible?: boolean
  phase?: ArcadePhase
  watchable?: boolean
  spectatorCount?: number
}

export interface ArcadeLobbyPlayer {
  id: string
  name: string
  avatarUrl?: string | null
  seat: number
  connected: boolean
  leftRoom?: boolean
}

export interface ArcadePlayer {
  id: string
  name: string
  avatarUrl?: string | null
  isBot?: boolean
  botDifficulty?: string | null
  isGuest?: boolean
  seat: number
  connected: boolean
  ready?: boolean
  disconnectForfeitAt?: string | null
  disconnectForfeited?: boolean
  leftRoom?: boolean
  isHost: boolean
}

export interface ArcadeChatMessage {
  id: string
  senderId: string
  senderName: string
  senderAvatarUrl?: string | null
  content: string
  createdAt: string
}

export interface ArcadeSpectator {
  id: string
  name: string
  avatarUrl?: string | null
  isGuest?: boolean
  targetPlayerId: string
  targetPlayerName: string
}

export interface ArcadeViewer {
  mode: 'player' | 'spectator'
  id: string
  accountId?: string
  name: string
  avatarUrl?: string | null
  isGuest?: boolean
  targetPlayerId: string
}

export type ArcadeGameRequestKind = 'undo' | 'draw' | 'score' | 'end_table'

export interface ArcadeGameRequest {
  kind: ArcadeGameRequestKind
  requesterId: string
  requesterName: string
  isMine: boolean
  hasApproved?: boolean
  canRespond?: boolean
  approvedPlayerIds?: string[]
  approvalCount?: number
  requiredApprovalCount?: number
}

export interface ArcadeAiDifficulty {
  key: string
  label: string
}

export interface ArcadeAiConfig {
  difficulties: ArcadeAiDifficulty[]
  defaultDifficulty: string
}

export interface ArcadeSnapshot {
  gameId?: string
  revision: number
  roomCode: string
  roomName?: string
  gameKey: ArcadeGameKey
  gameName: string
  phase: ArcadePhase
  statsEligible?: boolean
  hostTransferAt?: string | null
  options: Record<string, unknown>
  hostId: string
  self: { id: string; accountId?: string; name: string; seat: number; avatarUrl?: string | null; isGuest?: boolean }
  viewer?: ArcadeViewer
  players: ArcadePlayer[]
  spectators?: ArcadeSpectator[]
  requiredPlayers: number
  minimumPlayers?: number
  roundNumber: number
  winner: string | null
  winnerPlayerIds: string[]
  winReason: string | null
  ai?: ArcadeAiConfig | null
  actions: {
    canStart: boolean
    canRestart: boolean
    canAct: boolean
    canAddAiPlayer?: boolean
    canKickPlayers: boolean
    canDissolve: boolean
    canEditRules: boolean
    canRequestUndo: boolean
    canRequestDraw: boolean
    canRequestScore?: boolean
    canRequestEndTable?: boolean
    canResolveRequest: boolean
  }
  rematchReadyPlayerIds: string[]
  request: ArcadeGameRequest | null
  chat: {
    maxLength: number
    messages: ArcadeChatMessage[]
  }
  game: Record<string, unknown>
}

export interface ArcadeRealtimeFrame extends Record<string, unknown> {
  gameId?: string
  roomCode: string
  revision: number
  tick: number
}

export interface ArcadeSpectatorFrame {
  gameId?: string
  roomCode: string
  gameKey: ArcadeGameKey
  roundNumber: number
  targetPlayerId: string
  sequence: number
  state: Record<string, unknown>
}

export type ArcadePhase =
  | 'lobby'
  | 'setup'
  | 'bidding'
  | 'playing'
  | 'between_hands'
  | 'scoring'
  | 'finished'
  | 'role_reveal'
  | 'team_building'
  | 'team_voting'
  | 'mission_voting'
  | 'round_result'
  | 'lady_select'
  | 'lady_reveal'
  | 'assassination'
  | 'dagger_grant'
  | 'final_council'
  | 'exile_council_ballot'
  | 'exile_council_assassination_decision'
  | 'exile_council_assassination_target'
  | 'night'
  | 'discussion'
  | 'voting'
