import { categoryForGame } from './navigation'
import type { ArcadeGameKey } from './types/arcade'

const scenes = import.meta.glob<string>('./assets/game-hall/launcher/*.webp', {
  eager: true, query: '?url', import: 'default',
})

export function roomArtwork(gameKey: ArcadeGameKey) {
  const scene = gameKey === 'avalon' ? 'avalon' : categoryForGame(gameKey)?.id ?? 'community'
  return scenes[`./assets/game-hall/launcher/${scene}.webp`]
}
