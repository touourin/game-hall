<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, Check, ChevronRight } from '@lucide/vue'
import BaseModal from '../../components/ui/BaseModal.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { cellLabel, landmark, money, sprite, type MonopolyPlayer, type MonopolyView, type Power } from './city'

const props = defineProps<{ view: MonopolyView, player: MonopolyPlayer, busy: boolean, startSelling?: boolean }>()
const emit = defineEmits<{
  close: []
  prepare: [action: 'use_power' | 'sell_property', payload: Record<string, unknown>]
}>()

type Tool = Power | 'sell'
const tools = {
  sail: { title: '定向航行', hint: '任选前进 1–6 格', text: '代替掷骰，任选 1–6 格前进，沿途奖励和落点照常结算。', icon: '0 0' },
  swap: { title: '交换位置', hint: '换位后再掷骰', text: '与一位对手互换位置，再掷骰。交换时双方都不触发地块和起点奖励。', icon: '50% 0' },
  shield: { title: '免租护盾', hint: '本次移动免付租金', text: '接下来掷骰，无论停在哪块地产都免付租金。其他支出照常扣除，行动结束后失效。', icon: '100% 0' },
  boost: { title: '街区推广', hint: '下次收租 +50%', text: '指定一处地产，下次实际收租增加 50%。遇到免租玩家时保留效果。', icon: '0 100%' },
  sell: { title: '出售地产', hint: '七折变现 · 不耗券', text: '按地价和建设投入合计的 70% 回收现金。售出的地产重新待售，原街区可能不再成套。', icon: '50% 100%' },
}
const active = ref<Tool | null>(props.startSelling ? 'sell' : null)
const target = ref<string | number | null>(null)
const lots = computed(() => props.view.board.filter(lot => lot.ownerId === props.player.id))
const opponents = computed(() => props.view.players.filter(p =>
  !p.bankrupt && !p.jailedTurns && p.position !== props.player.position,
))
const destinations = computed(() => Array.from({ length: 6 }, (_, i) =>
  props.view.board[(props.player.position + i + 1) % props.view.board.length],
))
const chosenLot = computed(() => lots.value.find(lot => lot.index === target.value))

function unavailable(tool: Tool) {
  if (tool === 'sell') return props.view.legalActions.canSell ? '' : '暂无地产'
  if (!props.view.legalActions.canUsePower) return props.view.powerUsed ? '本回合已用券' : '航海券不足'
  if (tool === 'swap' && !opponents.value.length) return '暂无可交换的对手'
  if (tool === 'boost' && !lots.value.some(lot => !lot.boosted)) return '暂无可推广地产'
  return ''
}

const valid = computed(() => {
  if (!active.value || unavailable(active.value)) return false
  switch (active.value) {
    case 'sail': return target.value !== null
    case 'swap': return opponents.value.some(p => p.id === target.value)
    case 'boost': return chosenLot.value && !chosenLot.value.boosted
    case 'sell': return !!chosenLot.value
    case 'shield': return true
  }
})

function confirm() {
  const power = active.value
  if (!valid.value || !power || props.busy) return
  if (power === 'sell') {
    emit('prepare', 'sell_property', { index: target.value })
    return
  }
  const payload: Record<string, unknown> = { power }
  if (power === 'sail') payload.steps = target.value
  if (power === 'swap') payload.playerId = target.value
  if (power === 'boost') payload.index = target.value
  emit('prepare', 'use_power', payload)
}
</script>

<template>
  <BaseModal :title="active ? tools[active].title : '航海券与地产'" @close="emit('close')">
    <div class="tactics">
      <div class="balance">
        <i class="fortune-tool ticket" />
        <strong>航海券 {{ player.tickets }} / {{ view.maxTickets }}</strong>
        <span>现金 {{ money(player.cash) }}</span>
      </div>
      <template v-if="!active">
        <p>移动前可用 1 张券。经过起点或停在中央公园可获得 1 张。</p>
        <div class="toolbox">
          <button v-for="(tool, key) in tools" :key="key" type="button" :data-tool="key"
            :disabled="busy || !!unavailable(key)" @click="active = key; target = null">
            <i class="fortune-tool" :style="{ backgroundPosition: tool.icon }" />
            <strong>{{ tool.title }}</strong>
            <small>{{ unavailable(key) || tool.hint }}</small>
            <ChevronRight v-if="key === 'sell'" :size="18" />
          </button>
        </div>
      </template>
      <template v-else>
        <p>{{ tools[active].text }}</p>
        <div v-if="active === 'sail'" class="routes">
          <button v-for="(lot, i) in destinations" :key="lot.index" :aria-pressed="target === i + 1"
            type="button" @click="target = i + 1">
            <i class="fortune-landmark" :style="landmark(lot)" />
            <b>{{ i + 1 }} 格</b>
            <strong>{{ lot.name }}</strong>
            <small>{{ lot.ownerId === player.id ? '自己的地产' : cellLabel(lot, view.passStartBonus) }}</small>
          </button>
        </div>
        <div v-else-if="active === 'swap'" class="options">
          <button v-for="p in opponents" :key="p.id" type="button" :aria-pressed="target === p.id" @click="target = p.id">
            <i class="fortune-pawn" :style="sprite(p.seat, 2)" />
            <strong>{{ p.name }}</strong><span>{{ view.board[p.position].name }}</span>
          </button>
        </div>
        <div v-else-if="active === 'shield'" class="shield">
          <i class="fortune-tool" :style="{ backgroundPosition: tools.shield.icon }" />
        </div>
        <div v-else class="options">
          <button v-for="lot in lots" :key="lot.index" type="button"
            :aria-pressed="target === lot.index" :disabled="active === 'boost' && lot.boosted" @click="target = lot.index">
            <i class="fortune-landmark" :style="landmark(lot)" />
            <strong>{{ lot.name }}</strong>
            <span v-if="active === 'sell'">回收 {{ money(lot.salePrice) }}</span>
            <span v-else>{{ lot.boosted ? '推广中' : money(lot.rent) + ' → ' + money(lot.boostRent) }}</span>
          </button>
        </div>
        <p v-if="active === 'sell' && chosenLot" class="loss">
          售出{{ chosenLot.name }}后现金 {{ money(player.cash + (chosenLot.salePrice ?? 0)) }}，
          净资产减少 {{ money((chosenLot.price ?? 0) + chosenLot.houses * (chosenLot.upgradeCost ?? 0) - (chosenLot.salePrice ?? 0)) }}。
        </p>
      </template>
    </div>
    <template v-if="active" #footer>
      <UiButton compact @click="active = null"><ArrowLeft :size="16" />返回</UiButton>
      <UiButton class="apply" compact :disabled="busy || !valid" :variant="active === 'sell' ? 'danger' : 'primary'" @click="confirm">
        <Check :size="17" />{{ active === 'sell' ? '确认出售' : '使用 1 张航海券' }}
      </UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.tactics { margin-top: 14px; text-align: left; }
.balance, .options button { display: flex; align-items: center; gap: 8px; padding: 10px 12px; }
.balance { border-radius: 12px; background: var(--surface-inset); color: var(--accent); font-size: 14px; }
.balance i { width: 33px; }
.balance span, .options span { margin-left: auto; font-size: 13px; color: var(--text-soft); white-space: nowrap; }
p { color: var(--text-soft); margin: 14px 0; font-size: 14px; line-height: 1.6; }
.loss { color: var(--red); margin-bottom: 0; }
.toolbox, .routes, .options { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tactics button {
  cursor: pointer;
  border: 1px solid var(--line);
  background: linear-gradient(150deg, var(--surface-raised), var(--surface-inset));
  border-radius: 15px;
  font-size: 15px;
}
.tactics button:disabled { filter: grayscale(.65); opacity: .6; cursor: not-allowed; }
.tactics button:hover:enabled, .tactics button[aria-pressed=true] {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
  box-shadow: inset 0 0 0 1px var(--accent);
}
.toolbox button, .routes button { position: relative; display: grid; justify-items: center; gap: 5px; padding: 12px 3px; }
.toolbox i { width: 54px; filter: drop-shadow(0 4px 4px #0b243a40); }
.toolbox [data-tool=sell] { grid-column: 1 / -1; display: flex; align-items: center; justify-content: center; gap: 8px; }
.toolbox [data-tool=sell] i { width: 33px; }
small { font-size: 12px; color: var(--muted); }
.routes { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.routes i { width: 40px; }
.routes strong { font-size: 13px; }
.routes b { font-size: 13px; color: var(--accent); }
.options { grid-template-columns: 1fr; }
.options i { width: 38px; }
.options strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shield { text-align: center; }
.shield i { width: 90px; }
@media (max-width: 380px) {
  .balance, .options button { font-size: 12px; gap: 5px; padding: 7px; }
  .balance span, .options span, small { font-size: 11px; }
  .toolbox i { width: 40px; }
  .apply { padding-inline: 10px; }
}
</style>
