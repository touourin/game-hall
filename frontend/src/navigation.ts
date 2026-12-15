import type { RouteLocationNormalizedLoaded, RouteLocationRaw } from 'vue-router'
import { GAME_CATALOG } from './gameCatalog'
import { buildGameCategories, type GameCategoryId } from './gameCategories'

const categories = buildGameCategories(GAME_CATALOG)

export function navigationCategory(id: unknown) {
  return categories.find(category => category.id === id) ?? null
}

export function categoryForGame(gameKey: unknown) {
  return categories.find(item => item.games.some(game => game.key === gameKey))
}

export function categoryLocation(id: GameCategoryId): RouteLocationRaw {
  return { name: 'category', params: { categoryId: id } }
}

export function parentPage(route: Pick<RouteLocationNormalizedLoaded, 'name' | 'params'>): {
  to: RouteLocationRaw
  label: string
} {
  if (route.name === 'room') {
    return {
      to: { name: 'game', params: { gameKey: route.params.gameKey } },
      label: '返回游戏入口',
    }
  }
  if (route.name === 'game') {
    const category = categoryForGame(route.params.gameKey)
    if (category) {
      return { to: categoryLocation(category.id), label: `返回${category.name}` }
    }
  }
  return { to: { name: 'hall' }, label: '返回游戏分类' }
}
