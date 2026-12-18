import { BUILTIN_GAME_REGISTRATIONS, GAME_REGISTRATIONS } from './game-platform/registry'
import { roomArtwork } from './roomArtwork'
import { applyTheme, DEFAULT_THEME, themeNames, themes } from './theme'

describe('游戏入口横图', () => {
  afterEach(() => {
    applyTheme(DEFAULT_THEME)
    localStorage.clear()
  })

  it.each(themeNames)('%s 的每款自有游戏都有独立横图', theme => {
    applyTheme(theme)
    for (const { key } of BUILTIN_GAME_REGISTRATIONS) {
      expect(roomArtwork(key).src).toContain(`/launcher/${themes[theme].id}/${key}.webp`)
    }
  })

  it.each(themeNames)('%s 的社区游戏共用同一张横图，包括新接入的插件', theme => {
    applyTheme(theme)
    const shared = roomArtwork('plugin-example').src
    expect(shared).toContain(`/launcher/${themes[theme].id}/community.webp`)
    for (const { key, source } of GAME_REGISTRATIONS) {
      if (source === 'community') expect(roomArtwork(key).src).toBe(shared)
    }
  })
})
