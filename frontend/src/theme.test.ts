import { applyTheme, currentScheme, currentTheme, initializeTheme } from './theme'

describe('界面主题', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('game-hall:arcade-session', 'seat')
    document.head.innerHTML = '<meta name="theme-color" content="#fff">'
  })

  it.each(['amber', 'emerald', 'royal', 'midnight', 'unknown', null])(
    '没有有效选择时使用石墨黑并清理旧偏好 %s',
    (previous) => {
      if (previous) localStorage.setItem('game-hall:theme', previous)
      initializeTheme()
      expect(document.documentElement.dataset.theme).toBe('graphite')
      expect(document.documentElement.dataset.colorScheme).toBe('dark')
      expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#0b0b0d')
      expect(currentTheme.value).toBe('graphite')
      expect(localStorage.getItem('game-hall:theme')).toBeNull()
      expect(localStorage.getItem('game-hall:arcade-session')).toBe('seat')
    },
  )

  it('恢复雾白并同步浏览器配色，切回石墨黑时保留会话', () => {
    localStorage.setItem('game-hall:theme', 'pearl')
    initializeTheme()
    expect(currentTheme.value).toBe('pearl')
    expect(currentScheme.value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('pearl')
    expect(document.documentElement.dataset.colorScheme).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f5f5f7')
    applyTheme('graphite')
    expect(currentScheme.value).toBe('dark')
    expect(localStorage.getItem('game-hall:theme')).toBe('graphite')
    expect(localStorage.getItem('game-hall:arcade-session')).toBe('seat')
  })
})
