import type { ArcadeMembership } from '../../types/arcade'
import { gameRegistration } from '../registry'

export interface RoomExitPolicy {
  triggerLabel: string
  confirmation: {
    title: string
    description: string
    confirmLabel: string
    canDetach: boolean
  } | null
}

type ExitContext = Pick<ArcadeMembership, 'gameKey' | 'mode' | 'isActive' | 'isSolo'>

// Both the hall and the room use the game's registered exit rules.
export function roomExitPolicy(context: ExitContext): RoomExitPolicy {
  if (context.mode === 'spectator') {
    return { triggerLabel: '退出观战', confirmation: null }
  }
  if (!context.isActive) {
    return { triggerLabel: '退出房间', confirmation: null }
  }
  if (context.isSolo) {
    return {
      triggerLabel: '退出房间',
      confirmation: {
        title: '放弃本次挑战？',
        description: '退出将放弃当前进度，未完成的挑战不会记录成绩。',
        confirmLabel: '放弃并退出',
        canDetach: false,
      },
    }
  }
  const shell = gameRegistration(context.gameKey)?.presentation.roomShell
  return {
    triggerLabel: '退出房间',
    confirmation: {
      title: '离开当前对局？',
      description: shell?.activeExitDescription
        ?? '暂时返回会保留座位和进度；认输并退出将放弃本局，而且无法再返回。',
      confirmLabel: shell?.abandonLabel ?? '认输并退出',
      canDetach: true,
    },
  }
}
