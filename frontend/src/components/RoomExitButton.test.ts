import { mount } from '@vue/test-utils'
import RoomExitButton from './RoomExitButton.vue'
import { roomExitPolicy } from '../game-platform/presentation/roomExit'

describe('RoomExitButton', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('supports a game-specific multiplayer elimination label', async () => {
    const wrapper = mount(RoomExitButton, {
      props: {
        target: { room_code: 'TEST', player_id: 'p1', round_number: 1 },
        policy: roomExitPolicy({
          gameKey: 'poker', mode: 'player', isActive: true, isSolo: false,
        }),
      },
    })

    await wrapper.get('.exit-room-trigger').trigger('click')
    const dangerButton = document.body.querySelector<HTMLButtonElement>('.ui-button--danger')!
    expect(dangerButton.textContent).toContain('退出并淘汰')
    dangerButton.click()
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('abandon')).toHaveLength(1)
    wrapper.unmount()
  })
})
