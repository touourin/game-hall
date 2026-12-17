import { mount } from '@vue/test-utils'
import BackNavigationButton from './BackNavigationButton.vue'
import GameHomeHeader from './GameHomeHeader.vue'

describe('GameHomeHeader', () => {
  it('uses the shared top-left navigation button', async () => {
    const wrapper = mount(GameHomeHeader, {
      props: {
        backLabel: '返回棋类竞技',
      },
    })

    const back = wrapper.getComponent(BackNavigationButton)
    expect(back.props('label')).toBe('返回棋类竞技')

    await back.trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })
})
