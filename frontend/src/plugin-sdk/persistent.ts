/** A single account's authorized projection. No login credentials enter a plugin. */
export interface PersistentClient<T = unknown> {
  subscribe: (receive: (snapshot: T, serverTime: number) => void) => () => void
  command: <R = unknown>(action: string, payload?: Record<string, unknown>) => Promise<R>
  exit: () => void
}
