import { deepShaftPalette } from './deepShaftPalettes'
import { deepShaftProgress } from './deepShaftRenderer'
import { gameThemeMaterials } from '../../game-platform/presentation/gameThemeMaterials'

describe('deep shaft presentation', () => {
  it.each(['graphite', 'pearl'] as const)('使用%s 材质并区分不同类型的平台', (theme) => {
    const palette = deepShaftPalette(theme)
    const material = gameThemeMaterials(theme)
    expect(palette.backgroundCenter).toBe(material.scene.center)
    expect(palette.podBody).toBe(material.metal.body)
    expect(palette.podCore).toBe(material.metal.core)
    expect(Object.keys(palette.platforms)).toHaveLength(6)
    expect(palette.platforms.spikes.detail).not.toBe(palette.platforms.normal.detail)
    expect(palette.platforms.spring.detail).not.toBe(palette.platforms.crumble.detail)
  })

  it('将楼层进度限制在 0 到 100 之间', () => {
    expect(deepShaftProgress(-8)).toBe(0)
    expect(deepShaftProgress(42)).toBe(42)
    expect(deepShaftProgress(108)).toBe(100)
  })
})
