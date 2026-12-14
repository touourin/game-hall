import type { ThemeName } from '../../theme'

export interface GameThemeMaterials {
  scene: {
    top: string
    center: string
    bottom: string
    glow: string
    grid: string
    fog: string
    particle: string
  }
  stage: {
    top: string
    bottom: string
    edge: string
    innerEdge: string
    detail: string
    glow: string
    shadow: string
  }
  metal: {
    body: string
    side: string
    edge: string
    glass: string
    core: string
    glow: string
  }
  copy: {
    primary: string
    secondary: string
    onStage: string
    onStageOutline: string
  }
  semantic: {
    danger: string
    dangerStrong: string
    dangerGlow: string
    warning: string
    warningStrong: string
    warningGlow: string
    success: string
    successStrong: string
    successGlow: string
  }
}

const graphite: GameThemeMaterials = {
  scene: {
    top: '#141821',
    center: '#263350',
    bottom: '#0b0b0d',
    glow: 'rgba(125, 170, 244, .23)',
    grid: 'rgba(196, 214, 238, .12)',
    fog: 'rgba(148, 177, 224, .14)',
    particle: 'rgba(227, 239, 255, .68)',
  },
  stage: {
    top: '#3e526c',
    bottom: '#20293d',
    edge: '#d4e5ff',
    innerEdge: 'rgba(206, 224, 255, .55)',
    detail: '#849fbe',
    glow: 'rgba(131, 189, 255, .44)',
    shadow: 'rgba(4, 10, 21, .7)',
  },
  metal: {
    body: '#dce4ef',
    side: '#424e60',
    edge: '#f1f7ff',
    glass: '#6387b8',
    core: '#89efd6',
    glow: 'rgba(100, 239, 201, .74)',
  },
  copy: {
    primary: '#f5f5f7',
    secondary: '#bbc7d9',
    onStage: '#ffffff',
    onStageOutline: 'rgba(5, 10, 21, .95)',
  },
  semantic: {
    danger: '#ff8399',
    dangerStrong: '#ff557e',
    dangerGlow: 'rgba(255, 70, 122, .67)',
    warning: '#f2be72',
    warningStrong: '#ffe384',
    warningGlow: 'rgba(255, 200, 108, .78)',
    success: '#78dfb9',
    successStrong: '#59ffce',
    successGlow: 'rgba(106, 234, 196, .56)',
  },
}

const pearl: GameThemeMaterials = {
  scene: {
    top: '#f9fbff',
    center: '#e4edf9',
    bottom: '#c9d7ea',
    glow: 'rgba(255, 255, 255, .63)',
    grid: 'rgba(49, 72, 105, .15)',
    fog: 'rgba(80, 113, 162, .15)',
    particle: 'rgba(64, 89, 123, .63)',
  },
  stage: {
    top: '#f6f9ff',
    bottom: '#abbcd1',
    edge: '#37577e',
    innerEdge: 'rgba(255, 255, 255, .92)',
    detail: '#4d6483',
    glow: 'rgba(48, 107, 192, .28)',
    shadow: 'rgba(24, 42, 64, .33)',
  },
  metal: {
    body: '#f8fbff',
    side: '#6d839f',
    edge: '#223d60',
    glass: '#324f76',
    core: '#006f80',
    glow: 'rgba(28, 155, 182, .5)',
  },
  copy: {
    primary: '#171d29',
    secondary: '#324664',
    onStage: '#101e34',
    onStageOutline: 'rgba(255, 255, 255, .96)',
  },
  semantic: {
    danger: '#b22441',
    dangerStrong: '#cf1744',
    dangerGlow: 'rgba(204, 37, 74, .65)',
    warning: '#90520b',
    warningStrong: '#a95400',
    warningGlow: 'rgba(166, 91, 6, .76)',
    success: '#006451',
    successStrong: '#008065',
    successGlow: 'rgba(0, 139, 111, .47)',
  },
}

export const GAME_THEME_MATERIALS: Readonly<Record<ThemeName, GameThemeMaterials>> = { graphite, pearl }

export function gameThemeMaterials(theme: ThemeName): GameThemeMaterials {
  return GAME_THEME_MATERIALS[theme]
}
