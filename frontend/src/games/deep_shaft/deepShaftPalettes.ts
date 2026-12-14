import { gameThemeMaterials } from '../../game-platform/presentation/gameThemeMaterials'
import type { ThemeName } from '../../theme'
import type { PlatformKind } from './deepShaftEngine'

export interface ShaftMaterial {
  top: string
  side: string
  edge: string
  detail: string
  glow: string
}

export interface DeepShaftPalette {
  backgroundTop: string
  backgroundCenter: string
  backgroundBottom: string
  wall: string
  wallEdge: string
  grid: string
  rail: string
  railEdge: string
  railJoint: string
  fog: string
  depthText: string
  pressure: string
  pressureGlow: string
  podBody: string
  podSide: string
  podEdge: string
  podGlass: string
  podCore: string
  podGlow: string
  platforms: Record<PlatformKind, ShaftMaterial>
}

interface ShaftStructureMaterial {
  wall: string
  wallEdge: string
  rail: string
  railEdge: string
  railJoint: string
  platforms: Record<PlatformKind, ShaftMaterial>
}

const SHAFT_STRUCTURES: Readonly<Record<ThemeName, ShaftStructureMaterial>> = {
  pearl: {
    wall: 'rgba(195, 211, 231, .92)',
    wallEdge: 'rgba(49, 75, 107, .47)',
    rail: '#9cadc4',
    railEdge: '#566b89',
    railJoint: '#37577e',
    platforms: {
      normal: { top: '#f6f9ff', side: '#7188a6', edge: '#3d587a', detail: '#4a6284', glow: 'rgba(52, 94, 158, .16)' },
      spikes: { top: '#f8bdc8', side: '#af4257', edge: '#8e203a', detail: '#b32242', glow: 'rgba(178, 32, 74, .24)' },
      crumble: { top: '#f4d6a4', side: '#ab7339', edge: '#794a1f', detail: '#9c651d', glow: 'rgba(168, 95, 7, .19)' },
      conveyor_left: { top: '#aee0dd', side: '#40847e', edge: '#175e65', detail: '#00615c', glow: 'rgba(20, 128, 116, .2)' },
      conveyor_right: { top: '#aee0dd', side: '#40847e', edge: '#175e65', detail: '#00615c', glow: 'rgba(20, 128, 116, .2)' },
      spring: { top: '#d8c6f7', side: '#8261b1', edge: '#55368a', detail: '#6734aa', glow: 'rgba(125, 62, 183, .29)' },
    },
  },
  graphite: {
    wall: 'rgba(23, 30, 44, .86)',
    wallEdge: 'rgba(197, 216, 244, .24)',
    rail: '#38465b',
    railEdge: '#a1b0c5',
    railJoint: '#d4e5ff',
    platforms: {
      normal: { top: '#a3b3c8', side: '#39475a', edge: '#e1f1ff', detail: '#687d96', glow: 'rgba(131, 176, 219, .24)' },
      spikes: { top: '#aa657d', side: '#54253f', edge: '#ffc3cf', detail: '#ff7898', glow: 'rgba(255, 70, 122, .34)' },
      crumble: { top: '#b28b67', side: '#503430', edge: '#ffdeae', detail: '#724639', glow: 'rgba(244, 185, 110, .26)' },
      conveyor_left: { top: '#64969e', side: '#293854', edge: '#bbfbee', detail: '#75f5ed', glow: 'rgba(106, 234, 196, .3)' },
      conveyor_right: { top: '#64969e', side: '#293854', edge: '#bbfbee', detail: '#75f5ed', glow: 'rgba(106, 234, 196, .3)' },
      spring: { top: '#9273c6', side: '#35224e', edge: '#ecddff', detail: '#d2aafe', glow: 'rgba(179, 112, 255, .44)' },
    },
  },
}

export function deepShaftPalette(theme: ThemeName): DeepShaftPalette {
  const material = gameThemeMaterials(theme)
  const structure = SHAFT_STRUCTURES[theme]

  return {
    backgroundTop: material.scene.top,
    backgroundCenter: material.scene.center,
    backgroundBottom: material.scene.bottom,
    wall: structure.wall,
    wallEdge: structure.wallEdge,
    grid: material.scene.grid,
    rail: structure.rail,
    railEdge: structure.railEdge,
    railJoint: structure.railJoint,
    fog: material.scene.fog,
    depthText: material.copy.secondary,
    pressure: material.semantic.danger,
    pressureGlow: material.semantic.dangerGlow,
    podBody: material.metal.body,
    podSide: material.metal.side,
    podEdge: material.metal.edge,
    podGlass: material.metal.glass,
    podCore: material.metal.core,
    podGlow: material.metal.glow,
    platforms: structure.platforms,
  }
}
