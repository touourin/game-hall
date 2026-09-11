import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import RoomContentBoundary from './RoomContentBoundary.vue'

it('preserves outer controls and lets a failed child render be retried', async () => {
  const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
  let shouldFail = true
  const Child = defineComponent({ render() { if (shouldFail) throw new Error('failed game module'); return h('p', '游戏已恢复') } })
  const wrapper = mount(defineComponent({ render: () => h('main', [h('button', '退出房间'), h(RoomContentBoundary, { roomKey: 'MMJ4:p1' }, { default: () => h(Child) })]) }))
  await wrapper.vm.$nextTick()
  expect(wrapper.text()).toContain('退出房间')
  expect(wrapper.text()).toContain('房间画面加载失败')
  shouldFail = false
  await wrapper.get('.room-content-error button').trigger('click')
  expect(wrapper.text()).toContain('游戏已恢复')
  wrapper.unmount()
  errorLog.mockRestore()
})
