import { GAME_CATALOG } from '../../gameCatalog'
import { categoryForGame } from '../../navigation'
import type { ArcadeGameKey } from '../../types/arcade'

export type FeaturedGameEvents = {
  step: [direction: number]
  pick: [index: number]
  create: []
  join: []
  library: []
  rooms: []
}

const editions = [
  { key: 'avalon', title: 'AVALON', color: '#f8b04c', hue: 0 },
  { key: 'gomoku', title: 'GOMOKU', color: '#8ddcb8', hue: 77 },
  { key: 'doudizhu', title: 'LANDLORD', color: '#fd977b', hue: -50 },
  { key: 'pixel_push', title: 'PIXEL PUSH', color: '#79ccee', hue: 31 },
  { key: 'one_night_werewolf', title: 'WEREWOLF', color: '#d3a7fd', hue: 195 },
] as const

const stickers = import.meta.glob<string>('../../assets/game-hall/stickers/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})

export const featuredGames = editions.flatMap(edition => {
  const game = GAME_CATALOG.find(item => item.key === edition.key)
  if (!game) return []
  return [{
    ...edition,
    game,
    category: categoryForGame(game.key)?.name,
    sticker: stickers[`../../assets/game-hall/stickers/${game.key}.svg`],
  }]
})

export function pixelHue(key: ArcadeGameKey) {
  return editions.find((edition) => edition.key === key)?.hue ?? 0
}
