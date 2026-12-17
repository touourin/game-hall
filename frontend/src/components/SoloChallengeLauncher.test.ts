import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { GAME_CATALOG, isSoloGameKey } from '../gameCatalog'
import { defaultGameRules, gameRuleLabels } from '../gameRules'
import { applyTheme, DEFAULT_THEME } from '../theme'
import SoloChallengeLauncher from './SoloChallengeLauncher.vue'

const challenges = GAME_CATALOG.filter(game => isSoloGameKey(game.key))

describe('SoloChallengeLauncher', () => {
  afterEach(() => {
    applyTheme(DEFAULT_THEME)
    localStorage.clear()
  })

  it.each(challenges)('uses the shared entry and the actual player label for $key', async game => {
    const modelValue = defaultGameRules(game.key)
    const wrapper = mount(SoloChallengeLauncher, { props: { game, modelValue } })
    expect(wrapper.findAll('h1')).toHaveLength(1)
    expect(wrapper.get('h1').text()).toBe(game.name)
    expect(wrapper.get('.match-meta').text()).toContain(game.players)
    expect(wrapper.get('.solo-protocol b').text()).toBe('单人挑战')
    expect(wrapper.text()).not.toContain('挑战控制台')
    expect(wrapper.text()).not.toContain('可开始')
    if (game.source === 'community') {
      expect(wrapper.text()).toContain(game.description)
      for (const label of gameRuleLabels(game.key, modelValue)) expect(wrapper.text()).toContain(label)
    }
    const src = wrapper.find('.match-banner').attributes('src')
    applyTheme('pearl')
    await nextTick()
    if (src?.includes('/editions/')) {
      expect(src).toContain(`/editions/lunar/${game.key}.webp`)
      expect(wrapper.get('.match-banner').attributes('src')).toContain(`/editions/console/${game.key}.webp`)
    }
    expect(wrapper.get('h1').text()).toBe(game.name)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('start')).toHaveLength(1)
    await wrapper.setProps({ disabled: true })
    expect(wrapper.get('.solo-start-button').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('start')).toHaveLength(1)
    wrapper.unmount()
  })
})
