import { provide, reactive, type InjectionKey } from 'vue'

export interface Person {
  id: string
  name: string
  avatarUrl: string
  state: 'none' | 'friend' | 'incoming' | 'outgoing' | 'blocked'
}
export interface Contact extends Person {
  version: string
  online?: boolean | null
  unread?: number
  canInvite?: boolean
  lastSeq?: number
  preview?: string
  updatedAt: string
}
export type Preferences = {
  showOnline: boolean
  allowRequests: boolean
  allowInvites: boolean
}
export type Snapshot = { people: Contact[]; settings: Preferences }
export type Action = 'request' | 'accept' | 'decline' | 'cancel' | 'remove' | 'block' | 'unblock'
export type Message = { seq: number; mine: boolean; body: string; sentAt: string; expiresAt: string | null }
export type Page = { items: Message[]; more: boolean }
export type RequestFriends = <T>(path: string, body?: object, signal?: AbortSignal) => Promise<T>

export const panelKey: InjectionKey<{ visible: boolean; badge: number }> = Symbol('friends')

export function provideFriendPanel() {
  const panel = reactive({ visible: false, badge: 0 })
  provide(panelKey, panel)
  return panel
}

export function friendClient(access: string, token: string, lifetime: AbortSignal): RequestFriends {
  return async <T>(path: string, body?: object, signal?: AbortSignal): Promise<T> => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    if (lifetime.aborted) throw new Error('账号已退出')
    signal?.throwIfAborted()
    lifetime.addEventListener('abort', abort, { once: true })
    signal?.addEventListener('abort', abort, { once: true })
    const timeout = window.setTimeout(abort, 12000)
    try {
      const response = await fetch('/api/friends' + path, {
        method: path === '/preferences' ? 'PATCH' : body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json', 'X-Game-Hall-Access': access,
          Authorization: 'Bearer ' + token,
        },
        signal: controller.signal,
        cache: 'no-store',
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : '请求未完成，请检查输入后重试')
      }
      return data
    } catch (error) {
      if (signal?.aborted) throw error
      if (controller.signal.aborted) throw new Error('连接超时，请重试')
      if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('暂时无法连接好友服务')
      throw error
    } finally {
      window.clearTimeout(timeout)
      lifetime.removeEventListener('abort', abort)
      signal?.removeEventListener('abort', abort)
    }
  }
}

export function messageId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
}
