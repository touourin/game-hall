import { pixelPushPalette } from './pixelPushPalettes'
import { pixelPushArenaDimensions } from './pixelPushRenderer'
import { gameThemeMaterials } from '../../game-platform/presentation/gameThemeMaterials'

describe('pixel push presentation', () => {
  it.each(['graphite', 'pearl'] as const)('将%s 材质映射到擂台并保留状态色', (theme) => {
    const palette = pixelPushPalette(theme)
    const material = gameThemeMaterials(theme)
    expect(palette.voidCenter).toBe(material.scene.center)
    expect(palette.arenaTop).toBe(material.stage.top)
    expect(palette.playerName).toBe(material.copy.onStage)
    expect(new Set([palette.dangerEdge, palette.pulseCore, palette.brace]).size).toBe(3)
    expect(Object.values(palette).every(Boolean)).toBe(true)
  })

  it('保持擂台收缩几何', () => {
    const open = pixelPushArenaDimensions('moon_station', 0)
    const closed = pixelPushArenaDimensions('moon_station', 1_000)

    expect(open).toEqual({ halfWidth: 4_200, halfHeight: 2_700, radius: 760 })
    expect(closed).toEqual({ halfWidth: 2_050, halfHeight: 1_550, radius: 760 })
  })
})
