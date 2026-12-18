import { onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { socket } from '../../socket'
import { friendClient, type Snapshot } from './friends'

export function useFriendSnapshot(access: string, token: string, visible: () => boolean) {
  const lifetime = new AbortController()
  const api = friendClient(access, token, lifetime.signal)
  const data = shallowRef<Snapshot>()
  const offline = ref('')
  let inFlight: Promise<void> | undefined
  let pending = false
  let timer: number | undefined
  let debounce: number | undefined

  // All callers, including relationship actions, wait for the last requested snapshot.
  function refresh(): Promise<void> {
    if (inFlight) {
      pending = true
      return inFlight
    }
    inFlight = load()
    return inFlight
  }

  async function load() {
    do {
      pending = false
      try {
        const next = await api<Snapshot>('')
        if (lifetime.signal.aborted) break
        data.value = next
        offline.value = ''
      } catch (error) {
        if (lifetime.signal.aborted) break
        offline.value = (error as Error).message
      }
    } while (pending)
    inFlight = undefined
  }

  function sync() {
    if (document.hidden || debounce !== undefined) return
    debounce = window.setTimeout(() => {
      debounce = undefined
      void refresh()
    }, 120)
  }

  onMounted(() => {
    socket.on('friends:changed', sync)
    socket.on('connect', sync)
    document.addEventListener('visibilitychange', sync)
    // Recover lost notifications even when the panel stays closed.
    let ticks = 0
    timer = window.setInterval(() => {
      if (++ticks % 4 === 0 || visible() || offline.value) sync()
    }, 15000)
    void refresh()
  })

  onScopeDispose(() => {
    lifetime.abort()
    socket.off('friends:changed', sync)
    socket.off('connect', sync)
    document.removeEventListener('visibilitychange', sync)
    window.clearTimeout(debounce)
    window.clearInterval(timer)
  })

  return { api, data, offline, refresh, sync }
}
