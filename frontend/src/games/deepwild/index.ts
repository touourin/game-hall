import { defineAsyncComponent } from 'vue'
import deepwildDark from '../../assets/game-hall/icons/deepwild-dark.webp'
import deepwildLight from '../../assets/game-hall/icons/deepwild-light.webp'
import { socialTableCapabilities } from '../../game-platform/capabilities'
import { defineBuiltinGame } from '../../game-platform/defineGame'

export const planets = [
  ['moss', '苔海星', '气候温润，矿藏和水源分布均衡'],
  ['rust', '赤锈星', '富铜少水，离开通风区后储氧消耗快 35%'],
  ['frost', '霜环星', '地下湖密布，严寒使饱食度消耗快 20%'],
] as const

export const deepwildGame = defineBuiltinGame({
  key: 'deepwild',
  catalog: {
    order: 96,
    name: '深境纪元',
    players: { min: 2, max: 2, label: '1–2 人' },
    description: '深入异星地下，开凿矿井，经营一座会呼吸的聚落',
    tone: 'deepwild',
    category: '多人派对',
    artwork: { dark: deepwildDark, light: deepwildLight },
  },
  capabilities: socialTableCapabilities({ spectators: false, firstPlayer: false }),
  presentation: {
    component: defineAsyncComponent(() => import('./DeepwildGame.vue')),
    savedGamesComponent: defineAsyncComponent(() => import('./DeepwildSaves.vue')),
    roomLayout: 'immersive',
    skinKind: null,
    localPlay: {
      component: defineAsyncComponent(() => import('./DeepwildSolo.vue')),
      label: '单人探险',
      createLabel: '双人建房',
    },
    launcher: {
      kicker: '独自探索，或和伙伴一起挖通氧泉、架设电网，在三颗星球上安家。',
      title: '深境纪元',
      description: '两人共享据点和物资，分头勘探地层，调度居民采矿、种植和供氧。',
      accent: '#77ead9',
      glow: '#16796c',
    },
    roomShell: {
      casualNotice: '双人合作不计胜负。着陆后自动保存据点，原搭档都能从「双人存档」继续。',
      activeExitDescription: '退出探险会结束两人的本次联机。着陆后退出会保存据点，下次和原搭档从「双人存档」继续。游客需保留原来的有效身份。',
      abandonLabel: '退出探险',
      finishedLabel: '探险结束',
      rematchLabel: '再次出发',
    },
  },
  rules: {
    defaults: { allowGuests: true, allowSpectators: false, planet: 'moss', hard: false, listed: true },
    settingsGroups: [
      {
        key: 'planet',
        title: '着陆星球',
        description: '两人一起着陆。连通氧泉、建好工坊并备足燃料后，可前往其他星球',
        control: 'cards',
        columns: 3,
        options: planets,
      },
      {
        key: 'hard',
        title: '生存难度',
        description: '难度对两名玩家同时生效',
        control: 'cards',
        options: [
          [false, '险境', '队长倒下后可回到据点，约半数物资留在原地，可找回'],
          [true, '绝境', '消耗更快，敌人更强。队长倒下后，双方探险结束'],
        ],
      },
      {
        key: 'listed',
        title: '房间发现',
        description: '只和朋友一起玩时，可以选择私密房间',
        control: 'cards',
        options: [
          [true, '公开房间', '在大厅展示，其他玩家可以加入'],
          [false, '私密房间', '从大厅列表隐藏，通过邀请链接或房间号加入'],
        ],
      },
    ],
    labels: options => [
      planets.find(([id]) => id === options.planet)?.[1] ?? planets[0][1],
      options.hard ? '绝境' : '险境',
      options.saveId ? `据点续玩 · 第 ${options.savedDay} 天 · 仅原搭档` : '双人合作',
      options.listed === false ? '私密房间' : '公开房间',
      options.allowGuests ? '允许游客' : '仅登录玩家',
    ],
  },
})

export default deepwildGame
