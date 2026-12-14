import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AvalonPortraitGallery from './AvalonPortraitGallery.vue'
import { emptyAvalonRoleSkinProgress } from './roleSkinProgress'
import { defaultRoleSkinLoadout, roleArtwork } from './roleSkins'

async function openGallery(unlocked = false) {
  const wrapper = mount(AvalonPortraitGallery, {
    props: {
      progress: emptyAvalonRoleSkinProgress(unlocked),
      loadout: defaultRoleSkinLoadout(),
      busy: false,
    },
  })
  const dialog = wrapper.get('dialog').element
  dialog.showModal = vi.fn()
  dialog.close = vi.fn()
  await wrapper.get('.open-gallery').trigger('click')
  await nextTick()
  return wrapper
}

describe('Avalon portrait gallery', () => {
  it('opens on the ten ultimate portraits and lets players compare the same role across tiers', async () => {
    const wrapper = await openGallery()
    expect(wrapper.findAll('.collections button')).toHaveLength(4)
    expect(wrapper.findAll('.portrait')).toHaveLength(10)
    expect(wrapper.find('.detail img').exists()).toBe(false)
    await wrapper.get('[aria-label="放大查看莫甘娜"]').trigger('click')
    expect(wrapper.get('.detail img').attributes('src')).toBe(roleArtwork('morgana', 'grail-myth'))
    expect(wrapper.find('.crystal-bloom').exists()).toBe(true)
    await wrapper.findAll('.collections button')[2]!.trigger('click')
    expect(wrapper.get('.detail img').attributes('src')).toBe(roleArtwork('morgana', 'star-academy'))
    expect(wrapper.find('.crystal-bloom').exists()).toBe(false)
    await wrapper.findAll('.collections button')[1]!.trigger('click')
    expect(wrapper.get('.detail img').attributes('src')).toBe(roleArtwork('morgana', 'dark-chronicle'))
    expect(wrapper.find('.crystal-bloom').exists()).toBe(false)
    await wrapper.get('[aria-label="下一张"]').trigger('click')
    expect(wrapper.get('.detail img').attributes('src')).toBe(roleArtwork('mordred', 'dark-chronicle'))
    await wrapper.get('.back').trigger('click')
    expect(wrapper.find('.detail img').exists()).toBe(false)
    expect(wrapper.emitted('equip')).toBeUndefined()
    wrapper.unmount()
  })

  it('can equip either middle collection independently without unlocking the ultimate', async () => {
    const wrapper = await openGallery()
    const progress = emptyAvalonRoleSkinProgress()
    for (const role of Object.values(progress.roles)) role.upgradeUnlocked = true
    await wrapper.setProps({ progress })
    expect(wrapper.get('.equip').attributes('disabled')).toBeDefined()
    for (const index of [1, 2]) {
      await wrapper.findAll('.collections button')[index]!.trigger('click')
      await wrapper.get('.equip').trigger('click')
    }
    expect(wrapper.emitted('equip')).toEqual([['dark-chronicle'], ['star-academy']])
    wrapper.unmount()
  })

  it('keeps mixed loadouts untouched while a single role is locked or progress is pending', async () => {
    const wrapper = await openGallery()
    const progress = emptyAvalonRoleSkinProgress(false)
    for (const role of Object.values(progress.roles)) role.ultimateUnlocked = true
    progress.roles.minion.ultimateUnlocked = false
    await wrapper.setProps({ progress })
    expect(wrapper.get('.equip').text()).toContain('9 / 10')
    await wrapper.get('.equip').trigger('click')
    expect(wrapper.emitted('equip')).toBeUndefined()
    await wrapper.setProps({ progress: emptyAvalonRoleSkinProgress(true), busy: true })
    expect(wrapper.get('.equip').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ busy: false })
    await wrapper.get('.equip').trigger('click')
    expect(wrapper.emitted('equip')).toEqual([['grail-myth']])
    wrapper.unmount()
  })
})
