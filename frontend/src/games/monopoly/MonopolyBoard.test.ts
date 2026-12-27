import type { MonopolyView } from './city'
import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useArcadeStore } from '../../stores/arcade'
import type { ArcadeSnapshot } from '../../types/arcade'
import MonopolyBoard from './MonopolyBoard.vue'

function board() {
  return Array.from({ length: 24 }, (_, index) => ({
    index,
    name: index === 1 ? '星河街' : index === 0 ? '梦想启程' : `城市 ${index}`,
    type: index === 1 ? 'property' : index === 0 ? 'start' : 'rest',
    ...(index === 1
      ? {
          group: 'sky',
          groupLabel: '星空蓝',
          color: '#58a7d8',
          price: 800,
          baseRent: 160,
          upgradeCost: 400,
        }
      : {}),
    ownerId: null,
    ownerName: null,
    ownerColor: null,
    houses: 0,
    rent: index === 1 ? 160 : undefined,
    groupComplete: false,
  }))
}

function snapshot(turnStage: 'await_roll' | 'await_purchase' = 'await_roll'): ArcadeSnapshot {
  const cells = board()
  return {
    revision: 1,
    roomCode: 'RICH',
    gameKey: 'monopoly',
    gameName: '大富翁',
    options: { startingCash: 8000, maxRounds: 20 },
    phase: 'playing',
    hostId: 'p1',
    self: { id: 'p1', name: '玩家一', seat: 0 },
    players: [
      { id: 'p1', name: '玩家一', seat: 0, connected: true, isHost: true },
      { id: 'p2', name: '玩家二', seat: 1, connected: true, isHost: false },
    ],
    requiredPlayers: 4,
    minimumPlayers: 2,
    roundNumber: 1,
    winner: null,
    winnerPlayerIds: [],
    winReason: null,
    actions: {
      canStart: false,
      canRestart: false,
      canAct: true,
      canKickPlayers: false,
      canDissolve: false,
      canEditRules: false,
      canRequestUndo: false,
      canRequestDraw: false,
      canResolveRequest: false,
    },
    rematchReadyPlayerIds: [],
    request: null,
    chat: { maxLength: 300, messages: [] },
    game: {
      board: cells,
      players: [
        { id: 'p1', name: '玩家一', seat: 0, color: '#ef6f6c', position: turnStage === 'await_purchase' ? 1 : 0, cash: 8000, netWorth: 8000, propertyCount: 0, bankrupt: false, jailedTurns: 0, isCurrent: true },
        { id: 'p2', name: '玩家二', seat: 1, color: '#57a4e5', position: 0, cash: 8000, netWorth: 8000, propertyCount: 0, bankrupt: false, jailedTurns: 0, isCurrent: false },
      ],
      currentPlayerId: 'p1',
      maxTickets: 3,
      turnStage,
      lastRoll: turnStage === 'await_purchase' ? [3, 4] : null,
      currentRound: 1,
      maxRounds: 20,
      turnNumber: 1,
      passStartBonus: 1200,
      lastEvent: turnStage === 'await_purchase' ? '玩家一抵达星河街' : '玩家一先行',
      history: ['玩家一先行'],
      currentCell: turnStage === 'await_purchase' ? cells[1] : cells[0],
      standings: [
        { playerId: 'p1', name: '玩家一', netWorth: 8000, bankrupt: false },
        { playerId: 'p2', name: '玩家二', netWorth: 8000, bankrupt: false },
      ],
      legalActions: {
        canUsePower: turnStage === 'await_roll',
        canSell: false,
        canRoll: turnStage === 'await_roll',
        canBuy: turnStage === 'await_purchase',
        canDecline: turnStage === 'await_purchase',
        canUpgrade: false,
        canDeclineUpgrade: false,
      },
    },
  }
}

describe('MonopolyBoard', () => {
  it('renders the full city loop and rolls from the center console', async () => {
    const pinia = createPinia()
    const arcade = useArcadeStore(pinia)
    const action = vi.spyOn(arcade, 'action').mockResolvedValue()
    const wrapper = mount(MonopolyBoard, {
      props: { snapshot: snapshot() },
      global: { plugins: [pinia] },
    })

    expect(wrapper.findAll('.fortune-cell')).toHaveLength(24)
    expect(wrapper.text()).toContain('第 1 / 20 回合')
    expect(wrapper.text()).toContain('梦想启程')
    await wrapper.get('.fortune-primary').trigger('click')

    expect(action).toHaveBeenCalledWith('roll')
  })

  it('offers buy and decline actions after landing on an unowned property', async () => {
    const pinia = createPinia()
    const arcade = useArcadeStore(pinia)
    const action = vi.spyOn(arcade, 'action').mockResolvedValue()
    const wrapper = mount(MonopolyBoard, {
      props: { snapshot: snapshot('await_purchase') },
      global: { plugins: [pinia] },
    })

    expect(wrapper.text()).toContain('购买 ¥800')
    expect(wrapper.text()).toContain('暂不购买')
    await wrapper.get('.fortune-primary').trigger('click')

    expect(action).toHaveBeenCalledWith('buy_property')
  })
})

describe('MonopolyBoard interactions', () => {
  function render(state: ArcadeSnapshot) {
    const pinia = createPinia()
    const arcade = useArcadeStore(pinia)
    const action = vi.spyOn(arcade, 'action').mockResolvedValue()
    const wrapper = mount(MonopolyBoard, {
      props: { snapshot: state },
      global: { plugins: [pinia], stubs: { teleport: true } },
    })
    return { wrapper, arcade, action }
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('offers six destinations and animates a confirmed sail without rolling dice', async () => {
    vi.useFakeTimers()
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].tickets = 2
    const { wrapper, action } = render(state)
    await wrapper.get('.open-tactics').trigger('click')
    expect(wrapper.get('[data-tool=swap]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-tool=boost]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-tool=sail]').trigger('click')
    const routes = wrapper.findAll('.routes button')
    expect(routes).toHaveLength(6)
    expect(routes[0].text()).toContain('星河街')
    expect(wrapper.get('.apply').attributes('disabled')).toBeDefined()
    await routes[0].trigger('click')
    expect(action).not.toHaveBeenCalled()
    await wrapper.get('.apply').trigger('click')
    expect(action).toHaveBeenCalledWith('use_power', { power: 'sail', steps: 1, turnNumber: 1 })
    const next = snapshot('await_purchase')
    const landing = next.game as unknown as MonopolyView
    landing.lastRoll = null
    landing.lastMove = { playerId: 'p1', turnNumber: 1, dice: [], sailSteps: 1, path: [0, 1] }
    await wrapper.setProps({ snapshot: next })
    expect(wrapper.find('.compass').exists()).toBe(true)
    expect(wrapper.find('.rolling').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(600)
    expect(wrapper.get('.decision').text()).toContain('航行 1 格')
    wrapper.unmount()
  })

  it('shows the loss before selling, even when no tickets remain', async () => {
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].tickets = 0
    Object.assign(game.legalActions, { canSell: true, canUsePower: false })
    Object.assign(game.board[1], { ownerId: 'p1', salePrice: 560 })
    const { wrapper, action } = render(state)
    expect(wrapper.get('.open-tactics').text()).toContain('出售地产')
    await wrapper.get('.open-tactics').trigger('click')
    await wrapper.get('.options button').trigger('click')
    expect(wrapper.get('.loss').text()).toContain('¥8,560')
    expect(wrapper.get('.loss').text()).toContain('净资产减少 ¥240')
    expect(action).not.toHaveBeenCalled()
    await wrapper.get('.apply').trigger('click')
    expect(action).toHaveBeenCalledWith('sell_property', { index: 1, turnNumber: 1 })
    wrapper.unmount()
  })

  it('previews boosted rent and submits the selected property exactly once', async () => {
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].tickets = 2
    game.legalActions.canSell = true
    Object.assign(game.board[1], { ownerId: 'p1', boostRent: 240 })
    const { wrapper, action } = render(state)
    await wrapper.get('.open-tactics').trigger('click')
    await wrapper.get('[data-tool=boost]').trigger('click')
    expect(wrapper.get('.options button').text()).toContain('¥160 → ¥240')
    await wrapper.get('.options button').trigger('click')
    await wrapper.get('.apply').trigger('click')
    expect(action).toHaveBeenCalledExactlyOnceWith('use_power', { power: 'boost', index: 1, turnNumber: 1 })
    wrapper.unmount()
  })

  it('labels the protected roll and still allows a sale after activating the shield', async () => {
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].tickets = 1
    game.powerUsed = 'shield'
    Object.assign(game.legalActions, { canSell: true, canUsePower: false })
    Object.assign(game.board[1], { ownerId: 'p1', salePrice: 560 })
    const { wrapper, action } = render(state)
    expect(wrapper.get('.roll').text()).toContain('免租掷骰')
    await wrapper.get('.open-tactics').trigger('click')
    await wrapper.get('.options button').trigger('click')
    await wrapper.get('.dialog-close').trigger('click')
    await wrapper.get('.roll').trigger('click')
    expect(action).toHaveBeenCalledExactlyOnceWith('roll')
    wrapper.unmount()
  })

  it('discards stale selections when the turn changes and hides the menu from spectators', async () => {
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].tickets = 2
    game.players[1].position = 2
    const { wrapper, action } = render(state)
    await wrapper.get('.open-tactics').trigger('click')
    await wrapper.get('[data-tool=swap]').trigger('click')
    await wrapper.get('.options button').trigger('click')
    const next = structuredClone(state)
    const nextGame = next.game as unknown as MonopolyView
    nextGame.turnNumber++
    await wrapper.setProps({ snapshot: next })
    expect(wrapper.find('.tactics').exists()).toBe(false)
    expect(action).not.toHaveBeenCalled()
    await wrapper.setProps({ snapshot: { ...next, viewer: { id: 'watch', name: '旁观', mode: 'spectator', targetPlayerId: 'p1' } } })
    expect(wrapper.find('.open-tactics').exists()).toBe(false)
    wrapper.unmount()
  })

  it('previews all two-dice outcomes, including wraparound, without sending a move', async () => {
    const state = snapshot()
    const game = state.game as unknown as MonopolyView
    game.players[0].position = 23
    const { wrapper, action } = render(state)
    await wrapper.get('.board-tools [aria-pressed]').trigger('click')
    expect(wrapper.findAll('.reachable')).toHaveLength(11)
    const cells = wrapper.findAll('.fortune-cell')
    expect(cells[1].text()).toContain('2.8%')
    expect(cells[6].text()).toContain('16.7%')
    expect(cells[11].text()).toContain('2.8%')
    await cells[1].trigger('click')
    expect(wrapper.get('[role=dialog]').text()).toContain('基础租金 ¥160')
    await wrapper.get('.dialog-close').trigger('click')
    expect(action).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('plays a new route once, then shows the authoritative landing even if the turn advanced', async () => {
    vi.useFakeTimers()
    const { wrapper } = render(snapshot())
    const next = snapshot()
    const game = next.game as unknown as MonopolyView
    game.lastMove = { playerId: 'p1', turnNumber: 1, dice: [1, 1], path: [0, 1, 2, 6] }
    game.turnNumber = 2
    game.currentPlayerId = 'p2'
    game.legalActions.canRoll = false
    game.players[0].position = 6
    game.lastEvent = '玩家一被送往看守所'
    await wrapper.setProps({ snapshot: next })
    expect(wrapper.find('.rolling').exists()).toBe(true)
    expect(wrapper.find('.fortune-primary').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(550)
    expect(wrapper.findAll('.fortune-cell')[1].find('.hopping').exists()).toBe(true)
    await wrapper.setProps({ snapshot: structuredClone(next) })
    expect(wrapper.find('.rolling').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(1300)
    expect(wrapper.findAll('.fortune-cell')[6].find('.fortune-pawn').exists()).toBe(true)
    expect(wrapper.get('.turn-title').text()).toContain('玩家二')
    expect(wrapper.get('.report').text()).toBe(game.lastEvent)
    wrapper.unmount()
  })

  it('skips animation for reduced motion and after reconnecting', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { wrapper } = render(snapshot())
    const landed = snapshot('await_purchase')
    landed.game.lastMove = { playerId: 'p1', turnNumber: 1, dice: [1, 1], path: [23, 0, 1] }
    await wrapper.setProps({ snapshot: landed })
    expect(wrapper.find('.decision').exists()).toBe(true)
    vi.unstubAllGlobals()
    const reconnected = render(landed)
    expect(reconnected.wrapper.find('.rolling').exists()).toBe(false)
    expect(reconnected.wrapper.get('.decision').text()).toContain('购后现金¥7,200')
    wrapper.unmount()
    reconnected.wrapper.unmount()
  })

  it('previews set completion and upgrade costs using the server rent schedule', async () => {
    const state = snapshot('await_purchase')
    const game = state.game as unknown as MonopolyView
    game.board[1].setRents = [320, 320, 640, 1120]
    game.board[3] = { ...game.board[1], index: 3, name: '云港路', ownerId: 'p1' }
    const { wrapper, action } = render(state)
    expect(wrapper.get('.decision').text()).toContain('买下即可成套')
    expect(wrapper.get('.estimate b').text()).toBe('¥320')
    await wrapper.get('.fortune-actions button').trigger('click')
    expect(action).toHaveBeenCalledWith('decline_property')
    const upgrade = structuredClone(state)
    const upgraded = upgrade.game as unknown as MonopolyView
    upgraded.turnStage = 'await_upgrade'
    Object.assign(upgraded.board[1], { ownerId: 'p1', groupComplete: true, houses: 1, rent: 320 })
    Object.assign(upgraded.legalActions, { canBuy: false, canDecline: false, canUpgrade: true, canDeclineUpgrade: true })
    await wrapper.setProps({ snapshot: upgrade })
    expect(wrapper.get('.estimate').text()).toContain('¥320 → ¥640')
    expect(wrapper.get('.estimate').text()).toContain('升级后现金¥7,600')
    await wrapper.get('.fortune-actions button').trigger('click')
    expect(action).toHaveBeenCalledWith('decline_upgrade')
    await wrapper.get('.fortune-primary').trigger('click')
    expect(action).toHaveBeenCalledWith('upgrade_property')
    wrapper.unmount()
  })

  it('never offers perspective player controls to a spectator', async () => {
    const state = snapshot('await_purchase')
    state.viewer = { id: 'watch', name: '旁观', mode: 'spectator', targetPlayerId: 'p1' }
    const { wrapper } = render(state)
    expect(wrapper.find('.fortune-actions').exists()).toBe(false)
    expect(wrapper.text()).toContain('等待 玩家一 决定')
    await wrapper.setProps({ snapshot: { ...state, phase: 'finished', actions: { ...state.actions, canRestart: true } } })
    expect(wrapper.find('.rematch').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the server rematch vote and disables repeat votes after readiness', async () => {
    const state = snapshot()
    state.phase = 'finished'
    state.actions.canRestart = true
    state.winnerPlayerIds = ['p1']
    const { wrapper, arcade } = render(state)
    const restart = vi.spyOn(arcade, 'restartGame').mockResolvedValue(true)
    expect(wrapper.text()).toContain('你赢了')
    await wrapper.get('.rematch').trigger('click')
    expect(restart).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ snapshot: { ...state, rematchReadyPlayerIds: ['p1'] } })
    expect(wrapper.get('.rematch').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('1 / 2 人已准备')
    wrapper.unmount()
  })
})
