export interface MonopolyCell {
  index: number
  name: string
  type: 'start' | 'property' | 'chance' | 'tax' | 'jail' | 'bonus' | 'rest' | 'go_to_jail'
  icon?: string
  group?: string
  groupLabel?: string
  color?: string
  price?: number
  amount?: number
  baseRent?: number
  upgradeCost?: number
  ownerId: string | null
  ownerName: string | null
  ownerColor: string | null
  houses: number
  rent?: number
  setRents?: number[]
  boosted?: boolean
  boostRent?: number
  salePrice?: number
  groupComplete: boolean
}

export interface MonopolyPlayer {
  id: string
  name: string
  seat: number
  color: string
  position: number
  cash: number
  netWorth: number
  propertyCount: number
  bankrupt: boolean
  jailedTurns: number
  isCurrent: boolean
  tickets?: number
}

export type Power = 'sail' | 'swap' | 'shield' | 'boost'

export interface MonopolyView {
  board: MonopolyCell[]
  players: MonopolyPlayer[]
  currentPlayerId: string | null
  turnStage: 'await_roll' | 'await_purchase' | 'await_upgrade'
  lastRoll: number[] | null
  lastMove?: CityMove | null
  maxTickets?: number
  powerUsed?: Power | null
  currentRound: number
  maxRounds: number
  turnNumber: number
  passStartBonus: number
  lastEvent: string
  history: string[]
  currentCell: MonopolyCell | null
  standings: Array<{
    playerId: string
    name: string
    netWorth: number
    bankrupt: boolean
  }>
  legalActions: {
    canUsePower?: boolean
    canSell?: boolean
    canRoll: boolean
    canBuy: boolean
    canDecline: boolean
    canUpgrade: boolean
    canDeclineUpgrade: boolean
  }
}

export interface CityMove {
  turnNumber: number
  playerId: string
  dice: number[]
  sailSteps?: number
  path: number[]
}

const currency = new Intl.NumberFormat('zh-CN')
export function money(value: number | undefined) {
  return '¥' + currency.format(value ?? 0)
}

export function boardPosition(index: number) {
  if (index <= 6) return { gridRow: 7, gridColumn: 7 - index }
  if (index <= 12) return { gridRow: 13 - index, gridColumn: 1 }
  if (index <= 18) return { gridRow: 1, gridColumn: index - 11 }
  return { gridRow: index - 17, gridColumn: 7 }
}

// The first sixteen slots are in the 4x4 atlas, the last six in the 3x2 atlas.
const landmarks = [
  11, 0, 12, 6, 20, 1, 10, 7, 12, 2, 16, 13,
  8, 17, 12, 3, 14, 4, 9, 18, 12, 5, 19, 15,
]

export function sprite(index: number, columns: number) {
  const step = 100 / (columns - 1)
  return { backgroundPosition: (index % columns) * step + '% ' + Math.floor(index / columns) * step + '%' }
}

export function landmark(cell: MonopolyCell) {
  const slot = landmarks[cell.index]
  if (slot < 16) return sprite(slot, 4)
  return {
    backgroundImage: 'var(--extra-landmarks)',
    backgroundSize: '300% 200%',
    backgroundPosition: ((slot - 16) % 3) * 50 + '% ' + (slot < 19 ? 0 : 100) + '%',
  }
}

export function cellLabel(cell: MonopolyCell, bonus: number) {
  switch (cell.type) {
    case 'property': return cell.ownerId ? '租 ' + money(cell.rent) : money(cell.price)
    case 'tax': return '−' + money(cell.amount)
    case 'bonus': return '+' + money(cell.amount)
    case 'start': return '+' + money(bonus)
    case 'chance': return '随机事件'
    case 'jail': return '仅探访'
    case 'go_to_jail': return '停一轮'
    case 'rest': return '航海券 +1'
  }
}

export function district(board: MonopolyCell[], cell: MonopolyCell) {
  return board.filter(other => other.group === cell.group)
}

export function decisionPreview(game: MonopolyView, player: MonopolyPlayer, cell: MonopolyCell) {
  const upgrading = game.turnStage === 'await_upgrade'
  const completes = !upgrading && district(game.board, cell)
    .every(other => other.index === cell.index || other.ownerId === player.id)
  const cost = (upgrading ? cell.upgradeCost : cell.price) ?? 0
  const level = upgrading ? cell.houses + 1 : 0
  const rent = upgrading || completes ? cell.setRents?.[level] : cell.baseRent
  return { cost, completes, level, rent, remaining: player.cash - cost }
}

// These are the first landing odds. A chance card may move the pawn again.
export function landingOdds(position: number, length: number) {
  const odds = new Map<number, { steps: number, percent: string }>()
  for (let steps = 2; steps <= 12; steps++) {
    const ways = 6 - Math.abs(7 - steps)
    odds.set((position + steps) % length, { steps, percent: (ways / 36 * 100).toFixed(1) + '%' })
  }
  return odds
}
