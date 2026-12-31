import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from './router'
import { GAME_CATALOG } from './gameCatalog'
import { navigationCategory, parentPage } from './navigation'

describe('application routes', () => {
  beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
  afterEach(() => vi.unstubAllGlobals())

  it('gives every published game a category parent and every room a game parent', async () => {
    const router = createAppRouter(createMemoryHistory())
    for (const game of GAME_CATALOG) {
      await router.push({ name: 'room', params: { gameKey: game.key, roomCode: 'TEST' } })
      if (game.launchMode !== 'persistent') await router.replace(parentPage(router.currentRoute.value).to)
      expect(router.currentRoute.value.fullPath).toBe(`/games/${game.key}`)

      await router.replace(parentPage(router.currentRoute.value).to)
      const category = navigationCategory(router.currentRoute.value.params.categoryId)
      expect(category?.games.some(item => item.key === game.key)).toBe(true)
      if (game.source === 'community') expect(category?.id).toBe('community')
    }
  })

  it('opens category links directly and handles invalid category links', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/categories/board')
    expect(router.currentRoute.value.name).toBe('category')
    await router.replace(parentPage(router.currentRoute.value).to)
    expect(router.currentRoute.value.fullPath).toBe('/')
    await router.push('/categories/missing')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('opens a game with a stable path', async () => {
    const router = createAppRouter(createMemoryHistory())

    await router.push('/games/junqi')

    expect(router.currentRoute.value.name).toBe('game')
    expect(router.currentRoute.value.params.gameKey).toBe('junqi')
  })

  it('normalizes room codes in invitation paths', async () => {
    const router = createAppRouter(createMemoryHistory())

    await router.push('/games/xiangqi/rooms/a1b2')

    expect(router.currentRoute.value.name).toBe('room')
    expect(router.currentRoute.value.fullPath).toBe('/games/xiangqi/rooms/A1B2')
  })

  it('redirects legacy query invitations to the room route', async () => {
    const router = createAppRouter(createMemoryHistory())

    await router.push('/?game=avalon&room=h76x')

    expect(router.currentRoute.value.fullPath).toBe('/games/avalon/rooms/H76X')
  })

  it('keeps room-only legacy Avalon invitations working', async () => {
    const router = createAppRouter(createMemoryHistory())

    await router.push('/?room=test')

    expect(router.currentRoute.value.fullPath).toBe('/games/avalon/rooms/TEST')
  })

  it('returns invalid games and room codes to a valid page', async () => {
    const router = createAppRouter(createMemoryHistory())

    await router.push('/games/not-a-game')
    expect(router.currentRoute.value.fullPath).toBe('/')

    await router.push('/games/go/rooms/XX')
    expect(router.currentRoute.value.fullPath).toBe('/games/go')
  })
})
