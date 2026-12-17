import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { BUILTIN_GAME_REGISTRATIONS } from '../game-platform/registry'
import { applyTheme, DEFAULT_THEME } from '../theme'
import GameCardArtwork from './GameCardArtwork.vue'

describe('GameCardArtwork', () => {
  afterEach(() => {
    applyTheme(DEFAULT_THEME)
    localStorage.clear()
  })

  it.each(BUILTIN_GAME_REGISTRATIONS)('switches the $key illustration in place', async ({ key }) => {
    const wrapper = mount(GameCardArtwork, { props: { gameKey: key } })
    expect(wrapper.classes()).toContain(`art-${key}`)
    expect(wrapper.get('img').attributes('src')).toContain(`/editions/lunar/${key}.webp`)
    applyTheme('pearl')
    await nextTick()
    expect(wrapper.get('img').attributes('src')).toContain(`/editions/console/${key}.webp`)
    expect(wrapper.findAll('img')).toHaveLength(1)
    expect(wrapper.get('img').attributes('loading')).toBe('lazy')
    wrapper.unmount()
  })

  it('pairs both illustrations for every themed community title', () => {
    const covers = Object.keys(import.meta.glob('../assets/game-hall/editions/*/plugin-*.webp'))
    const keys = (theme: string) => covers.filter(path => path.includes('/' + theme + '/'))
      .map(path => path.split('/').at(-1)).sort()
    expect(keys('lunar').length).toBeGreaterThan(0)
    expect(keys('console')).toEqual(keys('lunar'))
  })

  it('provides a compact visual fallback when a plugin has no artwork', () => {
    const wrapper = mount(GameCardArtwork, {
      props: { gameKey: 'plugin-example', compact: true },
    })
    expect(wrapper.classes()).toContain('game-card-art--compact')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.game-card-art-fallback').exists()).toBe(true)
  })
})
