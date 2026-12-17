import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { gameCatalogItem } from '../gameCatalog'
import type { GameCategoryId } from '../gameCategories'
import { categoryLocation, navigationCategory, parentPage } from '../navigation'
import { useArcadeStore } from '../stores/arcade'
import type { ArcadeGameKey, GameCatalogItem } from '../types/arcade'

export function useArcadeNavigation() {
  const route = useRoute()
  const router = useRouter()
  const arcade = useArcadeStore()
  const selectedGame = computed(() => gameCatalogItem(route.params.gameKey))
  const selectedCategory = computed(() => navigationCategory(route.params.categoryId))
  const initialAction = computed(() => {
    const { action } = route.query
    if (route.name === 'game' && (action === 'create' || action === 'join')) return action
  })
  const parent = computed(() => initialAction.value
    ? { to: { name: 'hall' }, label: '返回大厅' }
    : parentPage(route))
  const backLabel = computed(() => parent.value.label)
  const invitedRoomCode = computed(() => (
    route.name === 'room' && typeof route.params.roomCode === 'string'
      ? route.params.roomCode
      : ''
  ))
  const routedRoomSnapshot = computed(() => {
    const snapshot = arcade.snapshot
    if (route.name !== 'room' || !snapshot) return null
    return snapshot.gameKey === selectedGame.value?.key && snapshot.roomCode === invitedRoomCode.value
      ? snapshot
      : null
  })

  function goToParent() {
    const destination = parent.value.to
    const previous = router.options.history.state.back
    // Reuse the existing parent entry when possible; direct links still have
    // a deterministic parent without sending the visitor outside the hall.
    if (typeof previous === 'string' && router.resolve(previous).fullPath === router.resolve(destination).fullPath) {
      router.back()
    } else {
      void router.replace(destination)
    }
  }

  function openCategory(id: GameCategoryId | null) {
    if (id) void router.push(categoryLocation(id))
    else goToParent()
  }

  function openGame(game: GameCatalogItem, action?: 'create' | 'join') {
    void router.push({ name: 'game', params: { gameKey: game.key }, query: action ? { action } : {} })
  }

  function openRoom(payload: { gameKey: ArcadeGameKey; roomCode: string }) {
    void router.push({ name: 'room', params: payload })
  }

  async function resumeRoom() {
    const origin = route.fullPath
    if (await arcade.returnToRoom() && route.fullPath === origin && arcade.snapshot) {
      openRoom({ gameKey: arcade.snapshot.gameKey, roomCode: arcade.snapshot.roomCode })
    }
  }

  // Cancel the old view before considering restoration for a new route.
  // Membership notifications alone must never choose a destination.
  watch(
    () => [
      route.fullPath,
      arcade.connected,
      arcade.membershipStatus,
      arcade.activeRoomCode,
      arcade.entryState,
      arcade.busy,
    ] as const,
    ([path], previous) => {
      if (previous && path !== previous[0]) {
        arcade.clearEntryError()
        if (!routedRoomSnapshot.value && (arcade.snapshot || arcade.entryState === 'loading')) {
          void arcade.detachRoom()
        }
      }
      if (route.name !== 'room' || !selectedGame.value || routedRoomSnapshot.value) return
      if (!arcade.connected || arcade.busy || arcade.membershipStatus !== 'ready') return
      void arcade.restoreRoute(selectedGame.value.key, invitedRoomCode.value)
    },
  )

  watch(() => arcade.closedRoomCode, (code) => {
    if (code && route.name === 'room' && invitedRoomCode.value === code) goToParent()
  })

  return {
    selectedGame,
    selectedCategory,
    initialAction,
    invitedRoomCode,
    routedRoomSnapshot,
    backLabel,
    goToParent,
    openCategory,
    openGame,
    openRoom,
    resumeRoom,
  }
}
