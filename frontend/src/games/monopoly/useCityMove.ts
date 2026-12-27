import { computed, onBeforeUnmount, ref, shallowRef, watch, type ComputedRef } from 'vue'
import type { CityMove, MonopolyView } from './city'

interface Playback {
  before: MonopolyView
  move: CityMove
}

// Only animate a new roll observed live. Reconnecting, chat updates and the
// follow-up purchase can all deliver the same roll in another snapshot.
export function useCityMove(game: ComputedRef<MonopolyView>) {
  const replay = shallowRef<Playback | null>(null)
  const step = ref(0)
  let timer: ReturnType<typeof setTimeout>

  function stop() {
    clearTimeout(timer)
    replay.value = null
  }

  function advance() {
    const path = replay.value?.move.path
    if (!path || step.value === path.length - 1) {
      stop()
      return
    }
    step.value++
    const transfer = step.value === path.length - 2 &&
      (path[step.value] + 1) % game.value.board.length !== path[step.value + 1]
    timer = setTimeout(advance, transfer ? 340 : step.value === path.length - 1 ? 260 : 112)
  }

  watch(game, (next, before) => {
    const move = next.lastMove
    if (move?.turnNumber === before.lastMove?.turnNumber) return
    stop()
    if (!move || move.turnNumber !== before.turnNumber ||
        move.playerId !== before.currentPlayerId || move.path.length < 2 ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    step.value = 0
    replay.value = { before, move }
    timer = setTimeout(advance, move.sailSteps ? 260 : 540)
  })
  onBeforeUnmount(stop)

  const view = computed(() => replay.value?.before ?? game.value)
  const moving = computed(() => replay.value?.move ?? null)
  const position = computed(() => moving.value?.path[step.value])
  const rolling = computed(() => !!moving.value && step.value === 0)
  return { view, moving, position, rolling }
}
