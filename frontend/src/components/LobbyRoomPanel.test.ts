import { mount } from '@vue/test-utils'
import LobbyRoomPanel from './LobbyRoomPanel.vue'

describe('LobbyRoomPanel', () => {
  it('renders real room data and emits the selected room', async () => {
    const room = {
      roomCode: 'NX42',
      roomName: '冠军桌',
      gameKey: 'avalon' as const,
      gameName: '阿瓦隆',
      hostName: '测试房主',
      playerCount: 6,
      maxPlayers: 10,
      options: {},
      phase: 'lobby' as const,
    }
    const wrapper = mount(LobbyRoomPanel, {
      props: { rooms: [room], connected: true },
    })

    expect(wrapper.text()).toContain('冠军桌')
    expect(wrapper.text()).toContain('6/10')
    expect(wrapper.text()).toContain('在线')

    await wrapper.get('.lobby-room-row').trigger('click')
    expect(wrapper.emitted('open')?.[0]?.[0]).toEqual(room)
  })

  it('shows an honest empty state while reconnecting', () => {
    const wrapper = mount(LobbyRoomPanel, {
      props: { rooms: [], connected: false },
    })

    expect(wrapper.findAll('.lobby-room-row')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('暂无房间')
    expect(wrapper.text()).toContain('重连中')
  })

  it('expands the real room list and distinguishes full and empty states', async () => {
    const rooms = Array.from({ length: 5 }, (_, i) => ({
      roomCode: 'AB0' + i, gameKey: 'go' as const, gameName: '围棋',
      hostName: '棋手', playerCount: 2, maxPlayers: 2, options: {},
    }))
    const wrapper = mount(LobbyRoomPanel, { props: { rooms, connected: true } })
    expect(wrapper.findAll('.lobby-room-row')).toHaveLength(3)
    expect(wrapper.text()).toContain('已满员')
    expect(wrapper.get('.lobby-room-row').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ playerRoomCode: 'AB00' })
    expect(wrapper.get('.lobby-room-row').attributes('disabled')).toBeUndefined()
    await wrapper.get('header button').trigger('click')
    expect(wrapper.findAll('.lobby-room-row')).toHaveLength(5)
    await wrapper.setProps({ rooms: [] })
    expect(wrapper.text()).toContain('暂无房间')
    await wrapper.get('header button').trigger('click')
    expect(wrapper.emitted('browse')).toHaveLength(1)
  })
})
