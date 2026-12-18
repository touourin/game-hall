import { computed, ref } from 'vue'
import moon from './assets/game-hall/launcher/lunar/avalon.webp'
import castle from './assets/game-hall/pixel-castle.webp'

// Keep the material keys stable for canvas renderers and third-party games.
// Only the visual identity is persisted and exposed to the page.
export const themes = {
  graphite: { id: 'lunar', label: '月蚀牌局', scheme: 'dark', background: '#060c1c', cover: moon },
  pearl: { id: 'console', label: '像素掌机', scheme: 'light', background: '#ececf3', cover: castle },
} as const
export type ThemeName = keyof typeof themes
export const themeNames = Object.keys(themes) as ThemeName[]
export const DEFAULT_THEME = 'graphite'
const themeKey = 'game-hall:theme'
const selected = ref<ThemeName>(DEFAULT_THEME)
export const currentTheme = computed(() => selected.value)
export const appearance = computed(() => themes[selected.value])
export const currentScheme = computed(() => appearance.value.scheme)

function renderTheme(theme: ThemeName): void {
  selected.value = theme
  const { id, scheme, background } = themes[theme]
  const root = document.documentElement
  root.dataset.theme = id
  root.dataset.colorScheme = scheme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
}

export function applyTheme(theme: ThemeName): void {
  renderTheme(theme)
  try {
    localStorage.setItem(themeKey, themes[theme].id)
  } catch {
    // The selection can still be used for this visit when storage is blocked.
  }
}

export function initializeTheme(): void {
  let theme: ThemeName = DEFAULT_THEME
  try {
    const saved = localStorage.getItem(themeKey)
    const match = themeNames.find(key => saved === key || saved === themes[key].id)
    if (match) {
      theme = match
      if (saved !== themes[match].id) localStorage.setItem(themeKey, themes[match].id)
    } else if (saved !== null) {
      localStorage.removeItem(themeKey)
    }
  } catch {
    // Private browsing may deny storage access.
  }
  renderTheme(theme)
}
