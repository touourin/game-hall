import { featuredArtwork } from './roomArtwork'
import { applyTheme, currentScheme, currentTheme, initializeTheme } from './theme'

describe('界面主题', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('game-hall:arcade-session', 'seat')
    document.head.innerHTML = '<meta name="theme-color" content="#fff">'
  })

  it.each(['amber', 'emerald', 'royal', 'midnight', 'unknown', null])(
    '没有有效选择时使用月蚀牌局并清理旧偏好 %s',
    (previous) => {
      if (previous) localStorage.setItem('game-hall:theme', previous)
      initializeTheme()
      expect(document.documentElement.dataset.theme).toBe('lunar')
      expect(document.documentElement.dataset.colorScheme).toBe('dark')
      expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#060c1c')
      expect(currentTheme.value).toBe('graphite')
      expect(localStorage.getItem('game-hall:theme')).toBeNull()
      expect(localStorage.getItem('game-hall:arcade-session')).toBe('seat')
    },
  )

  it.each([['graphite', 'lunar'], ['pearl', 'console'], ['lunar', 'lunar'], ['console', 'console']])(
    '将偏好 %s 恢复为 %s，不改变会话',
    (saved, expected) => {
      localStorage.setItem('game-hall:theme', saved)
      initializeTheme()
      expect(document.documentElement.dataset.theme).toBe(expected)
      expect(localStorage.getItem('game-hall:theme')).toBe(expected)
      expect(localStorage.getItem('game-hall:arcade-session')).toBe('seat')
    },
  )

  it('切换主题后按游戏保留像素色调或恢复分类画面', () => {
    applyTheme('pearl')
    expect(featuredArtwork('gomoku').style).toMatchObject({
      imageRendering: 'pixelated', filter: 'hue-rotate(77deg)',
    })
    expect(featuredArtwork('gomoku').style).not.toEqual(featuredArtwork('avalon').style)
    applyTheme('graphite')
    expect(featuredArtwork('gomoku').style).toBeUndefined()
    expect(featuredArtwork('gomoku').src).toContain('board.webp')
    expect(featuredArtwork('avalon').src).toContain('avalon.webp')
  })

  it('恢复像素掌机并同步浏览器配色，切回月蚀牌局时保留会话', () => {
    localStorage.setItem('game-hall:theme', 'pearl')
    initializeTheme()
    expect(currentTheme.value).toBe('pearl')
    expect(currentScheme.value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('console')
    expect(document.documentElement.dataset.colorScheme).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#ececf3')
    applyTheme('graphite')
    expect(currentScheme.value).toBe('dark')
    expect(localStorage.getItem('game-hall:theme')).toBe('lunar')
    expect(localStorage.getItem('game-hall:arcade-session')).toBe('seat')
  })
})
