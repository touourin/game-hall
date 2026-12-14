import { onBeforeUnmount, ref } from 'vue'

const motionKey = 'game-hall:motion'

export function useHallMotion() {
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const playing = ref(!media?.matches && localStorage.getItem(motionKey) !== 'off')

  function followSystem() {
    playing.value = !media?.matches && localStorage.getItem(motionKey) !== 'off'
  }

  function toggle() {
    playing.value = !playing.value
    if (playing.value) localStorage.removeItem(motionKey)
    else localStorage.setItem(motionKey, 'off')
  }

  media?.addEventListener('change', followSystem)
  onBeforeUnmount(() => media?.removeEventListener('change', followSystem))
  return { playing, toggle }
}
