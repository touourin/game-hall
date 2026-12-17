import { gameRegistration } from './game-platform/registry'
import { appearance } from './theme'
import type { ArcadeGameKey } from './types/arcade'

// Only URLs are bundled. The browser loads the visible cards for the active theme.
const covers = import.meta.glob<string>('./assets/game-hall/editions/*/*.webp', {
  eager: true, query: '?url', import: 'default',
})

export function gameCover(key: ArcadeGameKey) {
  const { id, scheme } = appearance.value
  const cover = covers[`./assets/game-hall/editions/${id}/${key}.webp`]
  if (cover) return cover

  // Independently published plugins can supply their own art without a hall release.
  const artwork = gameRegistration(key)?.catalog.artwork
  return artwork?.[scheme] ?? artwork?.dark
}
