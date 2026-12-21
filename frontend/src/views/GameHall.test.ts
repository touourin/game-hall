import { createPinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import deepwildSticker from '../assets/game-hall/stickers/deepwild.svg?url'
import { COMMUNITY_GAME_REGISTRATIONS } from '../communityGameRegistry'
import { GAME_CATALOG } from '../gameCatalog'
import { useArcadeStore } from '../stores/arcade'
import { initializeTheme } from '../theme'
import type { GameCatalogItem } from '../types/arcade'
import GameHall from './GameHall.vue'

enableAutoUnmount(afterEach)

function readyPinia() {
  const pinia = createPinia()
  const store = useArcadeStore(pinia)
  store.connected = true
  store.membershipStatus = 'ready'
  return pinia
}

describe('GameHall', () => {
  beforeEach(() => {
    localStorage.clear()
    initializeTheme()
  })

  it('shows category modules before selecting a game from a category', async () => {
    const wrapper = mount(GameHall, {
      props: {
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })

    expect(wrapper.findAll('.game-category-card')).toHaveLength(6)
    expect(wrapper.findAll('.game-library-card')).toHaveLength(0)
    expect(wrapper.find('.hall-hub').exists()).toBe(true)
    expect(wrapper.get('.hall-hub h1').text()).toBe('深境纪元')
    expect(wrapper.get('.hall-hub img').attributes('src')).toContain('launcher/lunar/deepwild')
    expect(wrapper.find('.lobby-room-panel').exists()).toBe(true)
    expect(wrapper.find('[aria-label="查看游戏分类"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="查找游戏"]').exists()).toBe(true)
    await wrapper.get('[aria-label="个人中心"]').trigger('click')
    expect(wrapper.get('.account-identity').text()).toContain('玩家账号 · tester')
    expect(wrapper.findAll('.account-bar-actions button')).toHaveLength(3)
    expect(wrapper.get('[aria-label="查看全部战绩"]').text()).toContain('全部战绩')
    expect(wrapper.get('.account-bar-actions').text()).toContain('退出登录')
    await wrapper.get('[aria-label="打开设置"]').trigger('click')
    expect(wrapper.emitted('settings')).toHaveLength(1)
    expect(wrapper.get('[aria-label="查看社区游戏分类"]').text()).toContain('社区游戏')
    expect(wrapper.get('[aria-label="查看社区游戏分类"]').text()).toContain(
      `${COMMUNITY_GAME_REGISTRATIONS.length} 款游戏`,
    )
    await wrapper.get('[aria-label="查看社区游戏分类"]').trigger('click')
    expect(wrapper.findAll('.game-library-card')).toHaveLength(COMMUNITY_GAME_REGISTRATIONS.length)
    for (const registration of COMMUNITY_GAME_REGISTRATIONS) {
      expect(wrapper.text()).toContain(registration.catalog.name)
    }
    if (!COMMUNITY_GAME_REGISTRATIONS.length) {
      expect(wrapper.get('[role="status"]').text()).toContain('社区作品正在准备中')
    }
    await wrapper.get('[aria-label="返回游戏分类"]').trigger('click')
    expect(wrapper.get('.brand').text()).toContain('竞技大厅')
    expect(wrapper.get('.hall-section-header').text()).toContain('游戏分类')
    await wrapper.get('[aria-label="查看棋类竞技分类"]').trigger('click')
    const gameCards = wrapper.findAll('.game-library-card')
    expect(gameCards).toHaveLength(5)
    expect(wrapper.text()).toContain('军旗')
    expect(wrapper.text()).toContain('国际象棋')
    expect(wrapper.find('.art-chess img').attributes('src')).toContain('chess')
    expect(wrapper.text()).toContain('秘密布阵，沿铁路突袭敌旗')

    await wrapper.get('[aria-label="查看游戏分类"]').trigger('click')
    expect(wrapper.findAll('.game-category-card')).toHaveLength(6)
    expect(wrapper.findAll('.game-library-card')).toHaveLength(0)
    await wrapper.get('[aria-label="查看棋类竞技分类"]').trigger('click')

    const gomoku = wrapper.findAll('.game-library-card').find(
      (card) => card.text().includes('五子棋'),
    )
    expect(gomoku).toBeDefined()
    await gomoku!.trigger('click')

    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
      key: 'gomoku',
      name: '五子棋',
    })
  })

  it('shows a guest seat without personal-record actions', async () => {
    const wrapper = mount(GameHall, {
      props: {
        account: {
          id: 'guest:1',
          username: '',
          playerName: '临时骑士',
          createdAt: '2026-08-02T00:00:00Z',
          isGuest: true,
        },
      },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })

    await wrapper.get('[aria-label="个人中心"]').trigger('click')
    expect(wrapper.text()).toContain('游客席位 · 对局不计战绩')
    expect(wrapper.find('[aria-label="查看全部战绩"]').exists()).toBe(false)
    expect(wrapper.get('.account-bar-actions').text()).toContain('退出游客模式')
    expect(wrapper.find('[aria-label="打开设置"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('好友')
  })

  it('uses the real lobby signal and opens the selected live room', async () => {
    const pinia = readyPinia()
    const arcade = useArcadeStore(pinia)
    arcade.availableRooms = [{
      roomCode: 'NX42',
      roomName: '冠军桌',
      gameKey: 'avalon',
      gameName: '阿瓦隆',
      hostName: '测试房主',
      playerCount: 6,
      maxPlayers: 10,
      options: {},
      phase: 'lobby',
    }]
    const wrapper = mount(GameHall, {
      props: {
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })

    expect(wrapper.get('.lobby-room-row').text()).toContain('冠军桌')
    await wrapper.get('.lobby-room-row').trigger('click')
    expect(wrapper.emitted('openRoom')?.[0]?.[0]).toEqual({
      gameKey: 'avalon',
      roomCode: 'NX42',
    })
  })

  it('shows room management above the spotlight', async () => {
    localStorage.setItem('game-hall:arcade-session', JSON.stringify({
      gameKey: 'avalon',
      roomCode: 'AVLN',
      playerId: 'player-1',
      resumeToken: 'resume-1',
    }))
    const pinia = readyPinia()
    useArcadeStore(pinia)
    const wrapper = mount(GameHall, {
      props: {
        account: {
          id: 'account-1',
          username: 'tester',
          playerName: '测试玩家',
          createdAt: '2026-08-01T00:00:00Z',
        },
      },
      global: { plugins: [pinia] },
    })

    const seat = wrapper.get('.current-room-card')
    expect(seat.text()).toContain('房间状态待确认')
    expect(seat.text()).toContain('阿瓦隆')
    expect(seat.text()).toContain('房间 AVLN')
    expect(seat.text()).toContain('返回房间')
    expect(wrapper.get('.hall-hub-copy').text()).toContain('深境纪元')

    await seat.get('button').trigger('click')
    expect(wrapper.emitted('resumeRoom')).toHaveLength(1)
  })

  it('switches cover and game icons from either theme entry while keeping the same hall', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: '', playerName: '玩家', isGuest: true, createdAt: '' } },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })
    await wrapper.get('[aria-label="切换到像素掌机"]').trigger('click')
    expect(localStorage.getItem('game-hall:theme')).toBe('console')
    expect(wrapper.get('.hall-hub img').attributes('src')).toContain('launcher/console/deepwild')
    expect(wrapper.get('.shortcuts img').attributes('src')).toContain('/editions/console/gomoku.webp')
    await wrapper.get('[aria-label="个人中心"]').trigger('click')
    expect(wrapper.get('.appearance [aria-pressed=true]').text()).toBe('像素掌机')
    await wrapper.get('.appearance [aria-pressed=false]').trigger('click')
    expect(wrapper.get('.appearance [aria-pressed=true]').text()).toBe('月蚀牌局')
    expect(wrapper.get('.hall-hub img').attributes('src')).toContain('launcher/lunar/deepwild')
    expect(wrapper.get('.shortcuts img').attributes('src')).toContain('/editions/lunar/gomoku.webp')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('keeps the current batch, game covers and actions consistent across the hall and library', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: '', playerName: '玩家', isGuest: true, createdAt: '' } },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })
    const titles = () => wrapper.findAll('.game-shortcut strong').map(node => node.text())
    const cover = wrapper.get('.game-shortcut .art-gomoku img').attributes('src')
    await wrapper.get('.game-shortcut[aria-label="打开五子棋"]').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'gomoku' })
    await wrapper.get('[aria-label="查看棋类竞技分类"]').trigger('click')
    expect(wrapper.get('.art-gomoku img').attributes('src')).toBe(cover)
    await wrapper.get('[aria-label="返回游戏分类"]').trigger('click')
    await wrapper.get('.quick header button').trigger('click')
    const batch = titles()
    expect(batch).toHaveLength(4)
    await wrapper.get('.theme-toggle').trigger('click')
    expect(titles()).toEqual(batch)
    expect(wrapper.findAll('.game-shortcut .play')).toHaveLength(4)
    await wrapper.get('.theme-toggle').trigger('click')
    expect(titles()).toEqual(batch)
    expect(wrapper.emitted('select')).toHaveLength(1)
  })

  it('opens Deepwild from quick play and the multiplayer room picker', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: '', playerName: '游客', isGuest: true, createdAt: '' } },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })
    const shortcut = '.game-shortcut[aria-label="打开深境纪元"]'
    for (let i = 0; i < GAME_CATALOG.length && !wrapper.find(shortcut).exists(); i += 4) {
      await wrapper.get('.quick header button').trigger('click')
    }
    await wrapper.get(shortcut).trigger('click')
    await wrapper.get('.lobby-room-panel header button').trigger('click')
    await wrapper.get('input[type="search"]').setValue('深境')
    expect(wrapper.get('.results button').text()).toContain('1–2 人 · 多人派对')
    await wrapper.get('.results button').trigger('click')
    expect(wrapper.emitted('select')).toMatchObject([[{ key: 'deepwild' }], [{ key: 'deepwild' }]])
  })

  it('opens the Deepwild mode picker from either theme and keeps the room-code shortcut', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()] },
    })
    const hero = wrapper.get('.hall-hub')
    expect(hero.get('.start').text()).toBe('进入游戏')
    expect(hero.get('.tarot.active img').attributes('src')).toContain('launcher/lunar/deepwild')
    await hero.get('.tarot.active').trigger('click')
    await hero.get('.start').trigger('click')
    await hero.get('.actions .ghost').trigger('click')
    await wrapper.get('.theme-toggle').trigger('click')
    expect(hero.get('.cart.selected img').attributes('src')).toBe(deepwildSticker)
    await hero.get('[aria-label="A 进入游戏"]').trigger('click')
    await hero.get('.cart.selected').trigger('click')
    const selections = wrapper.emitted<[GameCatalogItem, string?]>('select')!
    expect(selections.map(([game]) => game.key)).toEqual(Array(5).fill('deepwild'))
    expect(selections.map(([, action]) => action)).toEqual([undefined, undefined, 'join', undefined, undefined])
  })

  it('keeps five visible cards while rotating through all six recommendations', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()] },
    })
    const hero = wrapper.get('.hall-hub')
    for (const title of ['深境纪元', '阿瓦隆', '五子棋', '斗地主', '像素推推王', '一夜狼人']) {
      expect(hero.findAll('.tarot')).toHaveLength(5)
      expect(hero.findAll('.tarot')[2]?.classes()).toContain('active')
      expect(hero.get('h1').text()).toBe(title)
      await hero.get('.later').trigger('click')
    }
    expect(hero.get('h1').text()).toBe('深境纪元')
    await hero.get('.prior').trigger('click')
    expect(hero.get('h1').text()).toBe('一夜狼人')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('shares the current game across the deck and console, with distinct create and join actions', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()] },
    })
    expect(wrapper.findAll('.tarot')).toHaveLength(5)
    await wrapper.get('[aria-label="切换推荐到五子棋"]').trigger('click')
    await wrapper.get('.theme-toggle').trigger('click')
    expect(wrapper.findAll('.cart')).toHaveLength(5)
    expect(wrapper.get('.cart.selected').text()).toBe('五子棋')
    await wrapper.get('.east').trigger('click')
    expect(wrapper.get('.hall-hub h1').text()).toBe('斗地主')
    expect(wrapper.emitted('select')).toBeUndefined()
    await wrapper.get('[aria-label="B 凭码加入"]').trigger('click')
    await wrapper.get('[aria-label="A 创建房间"]').trigger('click')
    expect(wrapper.emitted('select')).toMatchObject([[{ key: 'doudizhu' }, 'join'], [{ key: 'doudizhu' }, 'create']])
    await wrapper.get('.theme-toggle').trigger('click')
    expect(wrapper.get('.tarot.active').text()).toContain('斗地主')
  })

  it('changes the spotlight without entering a game and remembers paused motion', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()] },
    })
    await wrapper.get('[aria-label="暂停动效"]').trigger('click')
    expect(localStorage.getItem('game-hall:motion')).toBe('off')
    await wrapper.get('[aria-label="切换推荐到像素推推王"]').trigger('click')
    expect(wrapper.get('.hall-hub h1').text()).toBe('像素推推王')
    expect(wrapper.emitted('select')).toBeUndefined()
    await wrapper.get('.start').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'pixel_push' })
  })

  it('changes recommendations on horizontal swipes without interrupting vertical scrolling', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()] },
    })
    const hero = wrapper.get('.hall-hub')
    async function swipe(dx: number, dy: number) {
      await hero.trigger('touchstart', { touches: [{ clientX: 150, clientY: 100 }] })
      await hero.trigger('touchend', { changedTouches: [{ clientX: 150 + dx, clientY: 100 + dy }] })
    }
    await swipe(-80, 110)
    expect(hero.get('h1').text()).toBe('深境纪元')
    await swipe(-80, 5)
    expect(hero.get('h1').text()).toBe('阿瓦隆')
    await swipe(110, 10)
    expect(hero.get('h1').text()).toBe('深境纪元')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('searches the live catalog and only offers multiplayer titles when opening a room', async () => {
    const wrapper = mount(GameHall, {
      props: { account: { id: '1', username: 'tester', playerName: '玩家', createdAt: '' } },
      global: { plugins: [readyPinia()], stubs: { teleport: true } },
    })
    const quick = wrapper.get('.shortcuts').text()
    await wrapper.get('.quick header button').trigger('click')
    expect(wrapper.get('.shortcuts').text()).not.toBe(quick)
    await wrapper.get('[aria-label="查找游戏"]').trigger('click')
    await wrapper.get('input[type="search"]').setValue('汉诺塔')
    await wrapper.get('.results button').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'hanoi' })
    await wrapper.get('.lobby-room-panel header button').trigger('click')
    expect(wrapper.get('.results').text()).not.toContain('汉诺塔')
    expect(wrapper.get('.results').text()).toContain('围棋')
  })
})
