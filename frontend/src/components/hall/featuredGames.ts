import { GAME_CATALOG } from '../../gameCatalog'
import { gameRegistration } from '../../game-platform/registry'
import { categoryForGame } from '../../navigation'

export type FeaturedGameEvents = {
  step: [direction: number]
  pick: [index: number]
  start: []
  join: []
  library: []
  rooms: []
}

const editions = [
  { key: 'deepwild', title: 'DEEPWILD', color: '#83e2d1' },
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
  const chooseMode = Boolean(gameRegistration(game.key)?.presentation.localPlay)
  return [{
    ...edition,
    game,
    chooseMode,
    startLabel: chooseMode ? '进入游戏' : '创建房间',
    category: categoryForGame(game.key)?.name,
    sticker: stickers[`../../assets/game-hall/stickers/${game.key}.svg`],
  }]
})

// Keep the active cover and up to two neighbours on each side in both themes.
export function visibleEditions(index: number) {
  const count = featuredGames.length
  const middle = Math.floor(count / 2)
  return featuredGames.flatMap((edition, slot) => {
    const offset = ((slot - index + count + middle) % count) - middle
    const distance = Math.abs(offset)
    if (distance > 2) return []
    const name = edition.game.name
    const label = distance ? '切换推荐到' + name : edition.chooseMode ? '进入' + name : '创建' + name + '房间'
    return [{ edition, slot, offset, distance, label }]
  }).sort((a, b) => a.offset - b.offset)
}
