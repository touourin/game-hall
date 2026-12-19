import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { rememberAccessToken } from '../access'
import { rememberAccountToken } from '../account'
import { gameCatalogItem } from '../gameCatalog'
import { useArcadeStore } from '../stores/arcade'
import ArcadeHome from './ArcadeHome.vue'

vi.mock('../games/deepwild/DeepwildSolo.vue', () => ({
  __esModule: true,
  default: {
    props: ['accountId'],
    emits: ['close'],
    template: '<button class="test-local" @click="$emit(\'close\')">{{ accountId }}</button>',
  },
}))

const deepwild = {
  game: gameCatalogItem('deepwild')!,
  account: { id: 'guest:1', username: '', playerName: '测试游客', createdAt: '', isGuest: true },
}

function readyPinia() {
  const pinia = createPinia()
  const store = useArcadeStore(pinia)
  store.connected = true
  store.membershipStatus = 'ready'
  return pinia
}

async function mountSaveEntry(roomCode?: string) {
  rememberAccessToken('entry')
  rememberAccountToken('guest')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      ok: true,
      saves: [{
        id: 'outpost-1', name: '地下温室', partner: '小夏', roomCode, day: 3, planet: 'frost',
        crew: 5, hard: true, updatedAt: '2026-12-18T13:00:00Z', guest: true,
      }],
    }),
  }))
  const pinia = readyPinia()
  const arcade = useArcadeStore(pinia)
  const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(false)
  const joinRoom = vi.spyOn(arcade, 'joinRoom').mockResolvedValue(false)
  const wrapper = mount(ArcadeHome, { props: deepwild, global: { plugins: [pinia] } })
  await vi.dynamicImportSettled()
  await flushPromises()
  return { wrapper, arcade, createRoom, joinRoom }
}

async function setChallengeRule(label: string) {
  const dialog = document.querySelector<HTMLElement>('.match-rule-modal')!
  const option = [...dialog.querySelectorAll<HTMLButtonElement>('.game-rule-settings button')]
    .find(button => button.textContent?.includes(label))
  expect(option).toBeDefined()
  option!.click()
  await flushPromises()
  dialog.querySelector<HTMLButtonElement>('footer button')!.click()
  await flushPromises()
}

describe('ArcadeHome', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
    document.body.innerHTML = ''
  })

  it('keeps account settings available from every game home', async () => {
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'xiangqi',
          name: '中国象棋',
          players: '2 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [readyPinia()] },
    })

    expect(wrapper.get('.arcade-home').classes()).toContain('adaptive-layout-root')
    expect(wrapper.find('.match-local-action').exists()).toBe(false)
    expect(wrapper.find('.deepwild-saves').exists()).toBe(false)

    await wrapper.get('[aria-label="打开设置"]').trigger('click')

    expect(wrapper.emitted('settings')).toHaveLength(1)
  })

  it('opens an account-specific local game offline and restores the same launcher on close', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    arcade.connected = false
    const createRoom = vi.spyOn(arcade, 'createRoom')
    const joinRoom = vi.spyOn(arcade, 'joinRoom')
    const startGame = vi.spyOn(arcade, 'startGame')
    const wrapper = mount(ArcadeHome, {
      props: deepwild,
      attachTo: document.body,
      global: { plugins: [pinia] },
    })
    const localButton = wrapper.get<HTMLButtonElement>('.match-local-action')
    expect(localButton.text()).toBe('单人探险')
    expect(localButton.element.disabled).toBe(false)
    expect(wrapper.get<HTMLButtonElement>('.match-coop-action').element.disabled).toBe(true)
    localButton.element.focus()
    await localButton.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('.test-local').text()).toBe(deepwild.account.id)
    expect(wrapper.get('main').attributes()).toHaveProperty('inert')
    await wrapper.get('.test-local').trigger('click')
    await flushPromises()
    expect(wrapper.find('.test-local').exists()).toBe(false)
    expect(wrapper.get('main').attributes()).not.toHaveProperty('inert')
    expect(document.activeElement).toBe(localButton.element)
    expect(createRoom).not.toHaveBeenCalled()
    expect(joinRoom).not.toHaveBeenCalled()
    expect(startGame).not.toHaveBeenCalled()
    expect(wrapper.emitted('roomEntered')).toBeUndefined()
    wrapper.unmount()
  })

  it('creates a cooperative room with the selected planet and difficulty', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(false)
    const wrapper = mount(ArcadeHome, {
      props: { ...deepwild, initialAction: 'create' },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    expect(wrapper.get('.match-coop-action').text()).toBe('双人建房')
    expect(wrapper.find('.spectator-browser').exists()).toBe(false)
    const dialog = document.querySelector<HTMLElement>('.match-rule-modal')!
    expect(dialog.textContent).toContain('苔海星')
    expect(dialog.textContent).toContain('赤锈星')
    for (const label of ['霜环星', '绝境', '私密房间']) {
      const option = [...dialog.querySelectorAll<HTMLButtonElement>('.game-rule-settings button')]
        .find(button => button.textContent?.includes(label))
      option!.click()
      await flushPromises()
    }
    expect(createRoom).not.toHaveBeenCalled()
    dialog.querySelector<HTMLButtonElement>('footer button')!.click()
    await flushPromises()
    expect(createRoom).toHaveBeenCalledWith('deepwild', {
      allowGuests: true, allowSpectators: false, planet: 'frost', hard: true, listed: false,
    })
    wrapper.unmount()
  })

  it('opens a saved world independently of room-code and new-game form drafts', async () => {
    const { wrapper, createRoom, joinRoom } = await mountSaveEntry()
    await wrapper.get('.match-join-action').trigger('click')
    expect(wrapper.get('.room-code-input').element).toHaveProperty('value', '')
    await wrapper.get('.deepwild-save button').trigger('click')
    expect(createRoom).toHaveBeenCalledWith('deepwild', { saveId: 'outpost-1' })
    expect(joinRoom).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="取消加入"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    expect(createRoom).toHaveBeenCalledTimes(2)
    expect(createRoom.mock.calls[1]?.[1]).not.toHaveProperty('saveId')
    wrapper.unmount()
  })

  it('enters an existing private room even if it is missing from the public list', async () => {
    const { wrapper, createRoom, joinRoom, arcade } = await mountSaveEntry('PRIV')
    joinRoom.mockImplementation(async () => {
      arcade.membership = {
        mode: 'player', roomCode: 'PRIV', gameKey: 'deepwild', gameName: '深境纪元',
        roomName: '地下温室', phase: 'lobby', playerId: 'p', gameId: 'lobby',
        roundNumber: 0, isActive: false, isSolo: false,
      }
      return true
    })
    await wrapper.get('.deepwild-save button').trigger('click')
    await flushPromises()
    expect(joinRoom).toHaveBeenCalledWith('deepwild', 'PRIV', undefined)
    expect(createRoom).not.toHaveBeenCalled()
    expect(wrapper.emitted('roomEntered')).toEqual([[{ gameKey: 'deepwild', roomCode: 'PRIV' }]])
    expect(wrapper.get('.current-room-card').text()).toContain('返回房间')
    wrapper.unmount()
  })

  it('requires confirmation and binds a saved-world switch to the original seat', async () => {
    const { wrapper, createRoom, arcade } = await mountSaveEntry()
    arcade.membership = {
      mode: 'player', roomCode: 'LIVE', gameKey: 'gomoku', gameName: '五子棋',
      roomName: '棋局', phase: 'playing', playerId: 'p', gameId: 'round',
      roundNumber: 1, isActive: true, isSolo: false,
    }
    const target = {
      game_id: 'round', room_code: 'LIVE', player_id: 'p',
      round_number: 1, membership_version: 3, abandon: true,
    }
    vi.spyOn(arcade, 'switchTarget', 'get').mockReturnValue(target)
    await flushPromises()
    await wrapper.get('.deepwild-save button').trigger('click')
    const modal = () => document.querySelector<HTMLElement>('.room-switch-modal')!
    expect(modal().textContent).toContain('地下温室')
    expect(modal().textContent).toContain('LIVE')
    expect(createRoom).not.toHaveBeenCalled()
    modal().querySelector<HTMLButtonElement>('.cancel')!.click()
    await flushPromises()
    expect(createRoom).not.toHaveBeenCalled()
    await wrapper.get('.deepwild-save button').trigger('click')
    modal().querySelector<HTMLButtonElement>('.confirm')!.click()
    await flushPromises()
    expect(createRoom).toHaveBeenCalledWith('deepwild', { saveId: 'outpost-1' }, '', target)
    wrapper.unmount()
  })

  it('keeps room invitations on the cooperative flow even with a stale create action', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const joinRoom = vi.spyOn(arcade, 'joinRoom').mockResolvedValue(false)
    const wrapper = mount(ArcadeHome, {
      props: { ...deepwild, invitedRoom: 'a1b2', initialAction: 'create' },
      global: { plugins: [pinia] },
    })
    await flushPromises()
    expect(wrapper.find('.match-local-action').exists()).toBe(false)
    expect(wrapper.find('.deepwild-saves').exists()).toBe(false)
    expect(document.querySelector('.match-rule-modal')).toBeNull()
    expect(wrapper.get<HTMLInputElement>('.room-code-input').element.value).toBe('A1B2')
    await wrapper.get('.match-hero form').trigger('submit')
    expect(joinRoom).toHaveBeenCalledWith('deepwild', 'A1B2', undefined)
    wrapper.unmount()
  })

  it('shows a compact return action on the matching game page', async () => {
    localStorage.setItem('game-hall:arcade-session', JSON.stringify({
      gameKey: 'go',
      roomCode: 'R8H2',
      playerId: 'player-1',
      resumeToken: 'resume-1',
    }))
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'go',
          name: '围棋',
          players: '2 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [readyPinia()] },
    })

    const returnCard = wrapper.get('.current-room-card')
    expect(returnCard.text()).toContain('房间状态待确认')
    expect(returnCard.text()).toContain('围棋')
    expect(returnCard.text()).toContain('房间 R8H2')
    expect(returnCard.text()).toContain('返回房间')

    await returnCard.get('button').trigger('click')
    expect(wrapper.emitted('resumeRoom')).toHaveLength(1)
  })

  it('opens a routed invitation in join mode with its room code', () => {
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'junqi',
          name: '军旗',
          players: '2 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
        invitedRoom: 'a1b2',
      },
      global: { plugins: [readyPinia()] },
    })

    expect(wrapper.get('.segmented-control .active').text()).toBe('加入房间')
    expect((wrapper.get('.room-code-input').element as HTMLInputElement).value).toBe('A1B2')
  })

  it('opens a live public room on its spectator targets and drops them when it disappears', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const wrapper = mount(ArcadeHome, {
      props: {
        game: { key: 'gomoku', name: '五子棋', players: '2 人', description: '测试' },
        account: { id: 'a', username: 'tester', playerName: '玩家', createdAt: '' },
        invitedRoom: 'LIVE',
      },
      global: { plugins: [pinia] },
    })
    arcade.availableRooms = [{
      roomCode: 'LIVE', gameKey: 'gomoku', gameName: '五子棋', hostName: '棋手',
      playerCount: 2, maxPlayers: 2, options: {}, phase: 'playing', watchable: true,
      players: [{ id: 'p', seat: 0, name: '棋手', connected: true, leftRoom: false }],
    }]
    await flushPromises()
    expect(wrapper.get('.spectator-browser').isVisible()).toBe(true)
    expect(wrapper.find('.match-join-strip').exists()).toBe(false)
    expect(wrapper.get('.spectator-targets').text()).toContain('棋手')
    const liveRooms = arcade.availableRooms
    arcade.availableRooms = []
    await flushPromises()
    expect(wrapper.find('.spectator-targets').exists()).toBe(false)

    arcade.membership = {
      mode: 'player', roomCode: 'LIVE', gameKey: 'gomoku', gameName: '五子棋',
      roomName: '棋局', phase: 'playing', playerId: 'p', gameId: 'round',
      roundNumber: 1, isActive: true, isSolo: false,
    }
    arcade.availableRooms = liveRooms
    await flushPromises()
    expect(wrapper.find('.spectator-room-list button').exists()).toBe(false)
    expect(wrapper.get('.match-join-strip').text()).toContain('返回房间')
  })

  it('submits the selected room rules when creating a game', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(false)
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'gomoku',
          name: '五子棋',
          players: '2 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })
    await wrapper.get('.match-rule-summary button').trigger('click')
    const renju = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.game-rule-settings button'),
    ).find((button) => button.textContent?.includes('有禁手连珠'))

    renju?.click()
    await wrapper.vm.$nextTick()
    document.querySelector<HTMLButtonElement>('.match-rule-modal > footer button')?.click()
    await wrapper.vm.$nextTick()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createRoom).toHaveBeenCalledWith(
      'gomoku',
      expect.objectContaining({
        winRule: 'renju',
        firstPlayer: 'random',
        openingRule: 'standard',
      }),
    )
    expect(createRoom.mock.calls[0]?.[1]).not.toHaveProperty('boardSize')
  })

  it('creates Avalon with the unchanged mode-specific rule combination', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(false)
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'avalon',
          name: '阿瓦隆',
          players: '5–10 人',
          description: '身份推理与团队博弈',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })
    await wrapper.get('.match-rule-summary button').trigger('click')
    const courtUndercurrent = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.game-rule-settings button'),
    ).find((button) => button.textContent?.includes('王庭暗流'))

    courtUndercurrent?.click()
    await wrapper.vm.$nextTick()
    document.querySelector<HTMLButtonElement>('.match-rule-modal > footer button')?.click()
    await wrapper.vm.$nextTick()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createRoom).toHaveBeenCalledWith('avalon', {
      mode: 'court_undercurrent',
      shadowMerlinEnabled: false,
      ladyEnabled: false,
      listed: true,
      allowGuests: true,
      allowSpectators: true,
      earlyAssassinationEnabled: false,
    })
  })

  it('starts a solo Hanoi challenge with the selected difficulty', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(true)
    const startGame = vi.spyOn(arcade, 'startGame').mockResolvedValue()
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'hanoi',
          name: '汉诺塔',
          players: '1 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })
    await wrapper.get('.solo-launcher [aria-haspopup="dialog"]').trigger('click')
    await setChallengeRule('6 层')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createRoom).toHaveBeenCalledWith('hanoi', { discCount: 6, allowSpectators: true })
    expect(startGame).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('把整座圆盘移到最右侧')
    expect(wrapper.find('[data-testid="solo-challenge-icon"] svg').exists()).toBe(true)
    expect(wrapper.find('.solo-game-mark').exists()).toBe(false)
  })

  it('starts an expert Minesweeper challenge with classic rules', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    const createRoom = vi.spyOn(arcade, 'createRoom').mockResolvedValue(true)
    const startGame = vi.spyOn(arcade, 'startGame').mockResolvedValue()
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'minesweeper',
          name: '扫雷',
          players: '1 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })
    await wrapper.get('.solo-launcher [aria-haspopup="dialog"]').trigger('click')
    await setChallengeRule('16×30')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createRoom).toHaveBeenCalledWith('minesweeper', { difficulty: 'expert', allowSpectators: true })
    expect(startGame).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('清除所有安全方格')
    expect(wrapper.find('[data-testid="solo-challenge-icon"] svg').exists()).toBe(true)
    expect(wrapper.find('.solo-game-mark').exists()).toBe(false)
  })

  it('shows reaction rules and the dedicated cover in the shared game entry', () => {
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'reaction',
          name: '反应挑战',
          players: '1 人',
          description: '盯住信号，挑战毫秒反应',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [readyPinia()] },
    })

    expect(wrapper.find('[data-testid="solo-challenge-icon"] svg').exists()).toBe(true)
    expect(wrapper.find('.solo-game-mark').exists()).toBe(false)
    expect(wrapper.text()).toContain('挑战你的毫秒反应')
    expect(wrapper.text()).toContain('保持待命')
    expect(wrapper.text()).toContain('三轮平均计榜')
  })

  it.each([
    ['reaction', true],
    ['hanoi', true],
  ] as const)(
    'uses the %s module capability to decide whether spectating is available',
    (gameKey, expected) => {
      const wrapper = mount(ArcadeHome, {
        props: {
          game: {
            key: gameKey,
            name: gameKey === 'reaction' ? '反应挑战' : '汉诺塔',
            players: '1 人',
            description: '测试',
          },
          account: {
            id: 'account-1',
            username: 'tester',
            playerName: '测试玩家',
            createdAt: '2026-08-01T00:00:00Z',
          },
        },
        global: { plugins: [readyPinia()] },
      })

      expect(wrapper.find('.spectator-browser').exists()).toBe(expected)
    },
  )

  it('keeps a private return path when the room disappears from public listings', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    arcade.membership = {
      roomCode: 'OLD2', gameKey: 'gomoku', gameName: '五子棋', roomName: '我的房间',
      gameId: 'lobby-1', playerId: 'p1', mode: 'player', phase: 'lobby',
      roundNumber: 0, isActive: false, isSolo: false,
      offlineExpiresAt: '2026-08-01T12:34:56Z',
    }
    const wrapper = mount(ArcadeHome, {
      props: {
        game: {
          key: 'gomoku',
          name: '五子棋',
          players: '2 人',
          description: '测试',
        },
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })

    const card = wrapper.get('.current-room-card')
    expect(card.text()).toContain('OLD2')
    expect(card.text()).toContain('前可返回')
    expect(wrapper.find('.match-room-item').exists()).toBe(false)
    await card.get('.ui-button--primary').trigger('click')
    expect(wrapper.emitted('resumeRoom')).toHaveLength(1)

    arcade.membership = null
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.current-room-card').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('OLD2')
    expect(wrapper.get('.match-primary-action').attributes('disabled')).toBeUndefined()
  })
})
