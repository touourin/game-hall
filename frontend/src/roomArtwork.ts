import board from './assets/game-hall/launcher/board.webp'
import cards from './assets/game-hall/launcher/cards.webp'
import party from './assets/game-hall/launcher/party.webp'
import social from './assets/game-hall/launcher/social.webp'
import { gameRegistration } from './game-platform/registry'
import { appearance } from './theme'
import type { ArcadeGameKey } from './types/arcade'

// Vite includes the URLs here. Only the selected scene is requested by the browser.
const scenes = import.meta.glob<string>('./assets/game-hall/launcher/*/*.webp', {
  eager: true, query: '?url', import: 'default',
})

export function roomArtwork(gameKey: ArcadeGameKey) {
  const theme = appearance.value.id
  const scene = gameRegistration(gameKey)?.source === 'official' ? gameKey : 'community'
  return { src: scenes[`./assets/game-hall/launcher/${theme}/${scene}.webp`] }
}

export type RoomArtwork = ReturnType<typeof roomArtwork>

// The hall carousel keeps its original category paintings and console palette.
const featured: Partial<Record<ArcadeGameKey, { painting: string; hue: number }>> = {
  gomoku: { painting: board, hue: 77 },
  doudizhu: { painting: cards, hue: -50 },
  pixel_push: { painting: party, hue: 31 },
  one_night_werewolf: { painting: social, hue: 195 },
}

export function featuredArtwork(gameKey: ArcadeGameKey) {
  const edition = featured[gameKey]
  if (appearance.value.id === 'console' && gameKey !== 'deepwild') {
    return {
      src: appearance.value.cover,
      style: { imageRendering: 'pixelated' as const, filter: `hue-rotate(${edition?.hue ?? 0}deg)` },
    }
  }
  return { src: edition?.painting ?? roomArtwork(gameKey).src }
}
