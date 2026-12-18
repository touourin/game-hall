import { flushPromises, mount } from '@vue/test-utils'
import { gameCatalogItem } from '../gameCatalog'
import MultiplayerMatchLauncher from './MultiplayerMatchLauncher.vue'

const game = {
  key: 'xiangqi' as const,
  name: '中国象棋',
  players: '2 人',
  description: '隔河列阵，步步攻守',
}

describe('MultiplayerMatchLauncher', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('offers one-tap creation with a dedicated scene and a compact rule summary', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: {
        game,
        gameKey: 'xiangqi',
        rooms: [],
        modelValue: {
          firstPlayer: 'random',
          allowUndo: true,
          allowDraw: true,
          allowGuests: true,
        },
        mode: 'create',
        roomCode: '',
      },
    })

    expect(wrapper.get('h1').text()).toBe('中国象棋')
    expect(wrapper.get('.match-banner').attributes('src')).toContain('/launcher/lunar/xiangqi.webp')
    expect(wrapper.get('.match-meta').text()).toContain('棋类竞技')
    expect(wrapper.text()).toContain('随机先手')
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('PRIVATE')
    expect(wrapper.get('form').classes()).toContain('adaptive-action-stack')
    expect(wrapper.get('.match-primary-action').classes()).toContain('adaptive-action-push')
    expect(wrapper.find('.room-browser').exists()).toBe(false)
  })

  it('opens the editor from the hall and only submits after explicit confirmation', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: {
        game, gameKey: 'xiangqi', rooms: [], mode: 'create', modelValue: {}, roomCode: '',
        initialAction: 'create', disabled: true,
      },
      global: { stubs: { teleport: true } },
    })
    await flushPromises()
    expect(wrapper.get('.match-rule-modal footer button').attributes('disabled')).toBeDefined()
    await wrapper.get('.match-name-field input').setValue('  周末棋社  ')
    expect(wrapper.emitted('submit')).toBeUndefined()
    await wrapper.setProps({ disabled: false })
    await wrapper.get('.match-rule-modal footer button').trigger('click')
    expect(wrapper.emitted('update:roomName')).toEqual([['周末棋社']])
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })

  it('changes the scene even within one category and hides unsupported spectator controls', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: { game: gameCatalogItem('avalon')!, gameKey: 'avalon', mode: 'create', modelValue: {}, rooms: [], roomCode: '' },
    })
    expect(wrapper.get('.match-banner').attributes('src')).toContain('avalon.webp')
    expect(wrapper.findAll('.match-room-browser header button')).toHaveLength(1)
    await wrapper.setProps({
      game: gameCatalogItem('one_night_werewolf')!, gameKey: 'one_night_werewolf', watchCount: 1,
    })
    expect(wrapper.get('.match-banner').attributes('src')).toContain('/launcher/lunar/one_night_werewolf.webp')
    await wrapper.get('.match-room-browser header button:last-of-type').trigger('click')
    expect(wrapper.emitted('update:showWatch')).toEqual([[true]])
    expect(wrapper.find('.match-room-empty').exists()).toBe(false)
  })

  it('submits a selected public room only once after the parent checks the new code', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: {
        game,
        gameKey: 'xiangqi',
        rooms: [{
          roomCode: 'A1B2',
          roomName: '楚河棋社',
          gameKey: 'xiangqi',
          gameName: '中国象棋',
          hostName: '棋友',
          playerCount: 1,
          maxPlayers: 2,
          options: {},
        }],
        modelValue: {},
        mode: 'create',
        roomCode: '',
      },
    })

    await wrapper.setProps({
      'onUpdate:mode': (mode) => { void wrapper.setProps({ mode }) },
      'onUpdate:roomCode': (roomCode) => { void wrapper.setProps({ roomCode }) },
    })
    await wrapper.get('.match-room-item').trigger('click')
    expect(wrapper.emitted('submit')).toHaveLength(1)

    expect(wrapper.emitted('update:mode')).toEqual([['join']])
    expect(wrapper.emitted('update:roomCode')).toEqual([['A1B2']])
    expect(wrapper.text()).toContain('楚河棋社')
    await wrapper.setProps({ disabled: true })
    await wrapper.get('.match-room-item').trigger('click')
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })

  it('distinguishes an occupied seat from a full room and blocks actions while syncing', async () => {
    const room = {
      roomCode: 'FULL', gameKey: game.key, gameName: game.name, hostName: '棋手',
      playerCount: 2, maxPlayers: 2, options: {},
    }
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: { game, gameKey: game.key, rooms: [room], modelValue: {}, mode: 'join', roomCode: 'FULL' },
    })
    const row = wrapper.get('.match-room-item')
    expect(row.text()).toContain('已满员')
    expect(row.attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ playerRoomCode: 'FULL' })
    expect(row.text()).toContain('返回')
    expect(row.attributes('disabled')).toBeUndefined()
    await wrapper.setProps({ unavailable: 'syncing' })
    expect(row.attributes('disabled')).toBeDefined()
    await row.trigger('click')
    expect(wrapper.emitted('update:roomCode')).toBeUndefined()
  })

  it('accepts a custom room name while creating', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      props: {
        game,
        gameKey: 'xiangqi',
        rooms: [],
        modelValue: {},
        mode: 'create',
        roomCode: '',
        roomName: '',
      },
    })

    await wrapper.get('.match-rule-summary button').trigger('click')
    const input = document.querySelector<HTMLInputElement>('.match-name-field input')!
    input.value = '周末棋社'
    input.dispatchEvent(new Event('input'))
    expect(wrapper.emitted('update:roomName')).toBeUndefined()
    document.querySelector<HTMLButtonElement>('.match-rule-modal footer button')!.click()

    expect(wrapper.emitted('update:roomName')).toEqual([['周末棋社']])
  })

  it('edits room rules in a focused modal and saves them explicitly', async () => {
    const wrapper = mount(MultiplayerMatchLauncher, {
      attachTo: document.body,
      props: {
        game,
        gameKey: 'xiangqi',
        rooms: [],
        modelValue: {
          firstPlayer: 'random',
          allowUndo: true,
          allowDraw: true,
          allowGuests: true,
        },
        mode: 'create',
        roomCode: '',
      },
    })

    await wrapper.get('.match-rule-summary button').trigger('click')
    const dialog = document.body.querySelector<HTMLElement>('.match-rule-modal')
    expect(dialog?.textContent).toContain('中国象棋房间规则')
    expect(dialog?.textContent).toContain('掉线保护 10 分钟')
    expect(dialog?.classList.contains('adaptive-dialog')).toBe(true)
    expect(dialog?.querySelector('.match-rule-body')?.classList.contains('adaptive-scroll-region')).toBe(true)
    expect(wrapper.element.contains(dialog)).toBe(false)

    const hostFirst = Array.from(
      dialog?.querySelectorAll<HTMLButtonElement>('.game-rule-settings button') ?? [],
    ).find((button) => button.querySelector('strong')?.textContent === '房主')
    hostFirst?.click()
    await wrapper.vm.$nextTick()
    dialog?.querySelector<HTMLButtonElement>('footer button')?.click()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toMatchObject({
      firstPlayer: 'host',
    })
    expect(document.body.querySelector('.match-rule-modal')).toBeNull()
  })
})
