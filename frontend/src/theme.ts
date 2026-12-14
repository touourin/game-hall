import { computed, ref } from 'vue'

export const DEFAULT_THEME = 'graphite'
const themeKey = 'game-hall:theme'
const themes = {
  graphite: { scheme: 'dark', background: '#0b0b0d' },
  pearl: { scheme: 'light', background: '#f5f5f7' },
} as const
export type ThemeName = keyof typeof themes

const selected = ref<ThemeName>(DEFAULT_THEME)
export const currentTheme = computed(() => selected.value)
export const currentScheme = computed(() => themes[selected.value].scheme)

function renderTheme(theme: ThemeName): void {
  selected.value = theme
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.colorScheme = themes[theme].scheme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themes[theme].background)
}

export function applyTheme(theme: ThemeName): void {
  renderTheme(theme)
  try {
    localStorage.setItem(themeKey, theme)
  } catch {
    // The selection can still be used for this visit when storage is blocked.
  }
}

export function initializeTheme(): void {
  let theme: ThemeName = DEFAULT_THEME
  try {
    const saved = localStorage.getItem(themeKey)
    if (saved === 'graphite' || saved === 'pearl') theme = saved
    else if (saved !== null) localStorage.removeItem(themeKey)
  } catch {
    // Private browsing may deny storage access.
  }
  renderTheme(theme)
}
