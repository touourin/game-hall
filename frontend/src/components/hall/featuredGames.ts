import { GAME_CATALOG } from '../../gameCatalog'
import { categoryForGame } from '../../navigation'

export type FeaturedGameEvents = {
  step: [direction: number]
  pick: [index: number]
  create: []
  join: []
  library: []
  rooms: []
}

const editions = [
  { key: 'avalon', title: 'AVALON', color: '#f8b04c' },
  { key: 'gomoku', title: 'GOMOKU', color: '#8ddcb8' },
  { key: 'doudizhu', title: 'LANDLORD', color: '#fd977b' },
  { key: 'pixel_push', title: 'PIXEL PUSH', color: '#79ccee' },
  { key: 'one_night_werewolf', title: 'WEREWOLF', color: '#d3a7fd' },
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
