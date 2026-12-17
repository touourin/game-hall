import { GAME_THEME_MATERIALS, gameThemeMaterials } from './gameThemeMaterials'

describe('game theme materials', () => {
  it('只提供月蚀牌局与像素掌机两套材质', () => {
    expect(Object.keys(GAME_THEME_MATERIALS)).toEqual(['graphite', 'pearl'])
  })
  it.each([
    ['graphite', '#0b0b0d', '#d4e5ff', '#ffffff'],
    ['pearl', '#c9d7ea', '#37577e', '#101e34'],
  ] as const)('%s 区分危险、警告和成功信号', (theme, bottom, edge, text) => {
    const { scene, stage, copy, semantic } = gameThemeMaterials(theme)
    expect(scene.bottom).toBe(bottom)
    expect(stage.edge).toBe(edge)
    expect(copy.onStage).toBe(text)
    expect(new Set([semantic.dangerStrong, semantic.warningStrong, semantic.successStrong]).size).toBe(3)
  })
})
