import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ArcadeLobbyRoom } from '../types/arcade'
import { useArcadeStore } from '../stores/arcade'
import SpectatorBrowser from './SpectatorBrowser.vue'

const room: ArcadeLobbyRoom = {
  roomCode: 'VIEW',
  roomName: '公开牌桌',
  gameKey: 'poker',
  gameName: '德州扑克',
  hostName: '房主',
  playerCount: 2,
  maxPlayers: 8,
  phase: 'playing',
  watchable: true,
  spectatorCount: 1,
  options: { allowSpectators: true },
  players: [
    { id: 'p1', name: '房主', seat: 0, connected: true },
    { id: 'p2', name: '玩家二', seat: 1, connected: true },
  ],
}

describe('SpectatorBrowser', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('drops the old targets when the code changes during a private lookup', async () => {
    let resolve!: (value: ArcadeLobbyRoom) => void
    vi.spyOn(useArcadeStore(), 'inspectWatchRoom').mockReturnValue(new Promise(done => { resolve = done }))
    const wrapper = mount(SpectatorBrowser, {
      props: { gameKey: 'poker', gameName: '德州扑克', rooms: [room] },
    })
    const input = wrapper.get('input')
    await input.setValue('view')
    expect(wrapper.find('.spectator-targets').exists()).toBe(true)
    await input.setValue('PRIV')
    expect(wrapper.find('.spectator-targets').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    await input.setValue('NEXT')
    resolve({ ...room, roomCode: 'PRIV' })
    await flushPromises()
    expect(wrapper.find('.spectator-targets').exists()).toBe(false)
    wrapper.unmount()
  })

  it('lets the viewer choose one player perspective', async () => {
    const wrapper = mount(SpectatorBrowser, {
      props: {
        gameKey: 'poker',
        gameName: '德州扑克',
        rooms: [room],
      },
    })

    await wrapper.get('.spectator-room-list button').trigger('click')
    const targetButtons = wrapper.findAll('.spectator-targets button')
    expect(targetButtons).toHaveLength(2)
    await targetButtons[1]!.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('watchPlayer')).toEqual([[
      { roomCode: 'VIEW', playerId: 'p2' },
    ]])
  })
})
