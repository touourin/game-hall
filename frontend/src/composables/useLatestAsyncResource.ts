import { onScopeDispose, ref, shallowRef } from 'vue'

export function useLatestAsyncResource<T>(
  initialValue: () => T,
  fallbackError: string,
) {
  const data = shallowRef<T>(initialValue())
  const loading = ref(false)
  const error = ref<string | null>(null)
  let active: AbortController | undefined

  async function execute(loader: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
    active?.abort()
    active = new AbortController()
    const { signal } = active
    data.value = initialValue()
    loading.value = true
    error.value = null

    try {
      const result = await loader(signal)
      if (signal.aborted) return null
      data.value = result
      return result
    } catch (caught) {
      if (signal.aborted) return null
      error.value = caught instanceof Error && caught.message.trim()
        ? caught.message
        : fallbackError
      return null
    } finally {
      if (!signal.aborted) {
        active = undefined
        loading.value = false
      }
    }
  }

  function reset(): void {
    active?.abort()
    active = undefined
    data.value = initialValue()
    loading.value = false
    error.value = null
  }

  onScopeDispose(() => active?.abort())

  return { data, loading, error, execute, reset }
}
