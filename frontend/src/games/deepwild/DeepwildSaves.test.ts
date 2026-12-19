import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { rememberAccessToken } from '../../access'
import { rememberAccountToken } from '../../account'
import { useArcadeStore } from '../../stores/arcade'
import DeepwildSaves from './DeepwildSaves.vue'

enableAutoUnmount(afterEach)

const entry = {
  id: 'mine', name: '红杉林', partner: '树苗', day: 12, crew: 7,
  planet: 'rust', hard: true, updatedAt: '2026-12-15T11:46:00Z', guest: false,
}

function response(saves: unknown[]) {
  return { ok: true, json: async () => ({ ok: true, saves }) }
}

function launch(guest = false) {
  const pinia = createPinia()
  const arcade = useArcadeStore(pinia)
  arcade.connected = true
  arcade.membershipStatus = 'ready'
  const wrapper = mount(DeepwildSaves, { props: { guest }, global: { plugins: [pinia] } })
  return { arcade, wrapper }
}

describe('Deepwild cooperative saves', () => {
  beforeEach(() => {
    rememberAccessToken('entry-token')
    rememberAccountToken('player-token')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('uses hall credentials only and offers the right action for each outpost', async () => {
    const pending = { ...entry, id: 'other', guest: true, roomCode: 'LOBB' }
    const fetch = vi.fn().mockResolvedValue(response([entry, pending]))
    vi.stubGlobal('fetch', fetch)
    const { wrapper } = launch()
    await flushPromises()
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/deepwild/saves', expect.objectContaining({
      cache: 'no-store',
      headers: { 'X-Game-Hall-Access': 'entry-token', Authorization: 'Bearer player-token' },
    }))
    const [first, second] = wrapper.findAll('.deepwild-save')
    for (const text of ['红杉林', '树苗', '第 12 天', '7 名居民', '赤锈星', '绝境', '继续据点']) {
      expect(first!.text()).toContain(text)
    }
    expect(first!.get('time').attributes('datetime')).toBe(entry.updatedAt)
    expect(second!.text()).toContain('房间 LOBB')
    expect(second!.text()).toContain('进入房间')
    expect(wrapper.text()).toContain('原游客身份')
    await first!.get('button').trigger('click')
    await second!.get('button').trigger('click')
    expect(wrapper.emitted('resume')).toEqual([
      [{ saveId: 'mine', name: '红杉林' }],
      [{ saveId: 'other', name: '红杉林', roomCode: 'LOBB' }],
    ])
  })

  it('distinguishes a failed read from no saves, and allows guests to retry', async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response([entry]))
    vi.stubGlobal('fetch', fetch)
    const { wrapper } = launch(true)
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toContain('无法读取')
    const refresh = wrapper.get('[aria-label="刷新双人存档"]')
    await refresh.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('自动存档')
    expect(wrapper.text()).toContain('游客凭证')
    await refresh.trigger('click')
    await flushPromises()
    expect(wrapper.get('.deepwild-save').text()).toContain('红杉林')
  })

  it('never lets stale reads replace a current room after reconnecting', async () => {
    let resolve!: (data: ReturnType<typeof response>) => void
    const previous = new Promise<ReturnType<typeof response>>(done => { resolve = done })
    const fetch = vi.fn().mockReturnValueOnce(previous)
      .mockResolvedValue(response([{ ...entry, roomCode: 'LIVE' }]))
    vi.stubGlobal('fetch', fetch)
    const { wrapper, arcade } = launch()
    arcade.connected = false
    await flushPromises()
    expect(wrapper.text()).toContain('连接大厅')
    expect(fetch.mock.calls[0]![1].signal.aborted).toBe(true)
    arcade.connected = true
    await flushPromises()
    resolve(response([entry]))
    await flushPromises()
    expect(wrapper.get('.deepwild-save button').text()).toContain('进入房间')
    arcade.busy = true
    await flushPromises()
    expect(wrapper.get<HTMLButtonElement>('.deepwild-save button').element.disabled).toBe(true)
  })
})
