import { mount } from '@vue/test-utils'
import type { BuiltinArcadeGameKey } from '../types/arcade'
import GameCardArtwork from './GameCardArtwork.vue'

const artworkSlugs: Record<BuiltinArcadeGameKey, string> = {
  avalon: 'avalon',
  chess: 'chess',
  departed_suspicion: 'departed-suspicion',
  one_night_werewolf: 'one-night-werewolf',
  gomoku: 'gomoku',
  xiangqi: 'xiangqi',
  go: 'go',
  poker: 'poker',
  doudizhu: 'doudizhu',
  junqi: 'junqi',
  pixel_push: 'pixel-push',
  reaction: 'reaction',
  deep_shaft: 'deep-shaft',
  schulte: 'schulte',
  critical_crossing: 'critical-crossing',
  minesweeper: 'minesweeper',
  hanoi: 'hanoi',
  tetris: 'tetris',
  monopoly: 'monopoly',
}

describe('GameCardArtwork', () => {
  it.each(Object.entries(artworkSlugs))('maps %s to its dark premium icon asset', (gameKey, slug) => {
    const wrapper = mount(GameCardArtwork, {
      props: { gameKey: gameKey as BuiltinArcadeGameKey },
    })

    expect(wrapper.classes()).toContain(`art-${gameKey}`)
    expect(wrapper.get('img').attributes('src')).toContain(`${slug}-dark`)
    expect(wrapper.find('.game-card-art-fallback').exists()).toBe(false)
  })

  it('loads a single cover in the lobby', () => {
    const wrapper = mount(GameCardArtwork, { props: { gameKey: 'go' } })
    expect(wrapper.findAll('img')).toHaveLength(1)
    expect(wrapper.get('img').attributes('src')).toContain('go-dark')
  })

  it('keeps a visual fallback for a plugin key', () => {
    const wrapper = mount(GameCardArtwork, {
      props: { gameKey: 'plugin-example' },
    })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.game-card-art-fallback').exists()).toBe(true)
  })

  it('provides a compact artwork size for plugin lists', () => {
    const wrapper = mount(GameCardArtwork, {
      props: { gameKey: 'plugin-example', compact: true },
    })

    expect(wrapper.classes()).toContain('game-card-art--compact')
  })
})
