<script setup lang="ts">
import { computed } from 'vue'
import BaseModal from '../../components/ui/BaseModal.vue'
import { cellLabel, district, landmark, money, type MonopolyView } from './city'

const props = defineProps<{ view: MonopolyView, selection: number | 'rules' }>()
defineEmits<{ inspect: [index: number], close: [] }>()
const cell = computed(() => props.selection === 'rules' ? null : props.view.board[props.selection])
const visitors = computed(() => props.view.players
  .filter(p => !p.bankrupt && p.position === cell.value?.index)
  .map(p => p.name).join('、'))
const descriptions = computed(() => ({
  start: '每次经过或回到起点，都能领取 ' + money(props.view.passStartBonus) + ' 和 1 张航海券。',
  chance: '随机抽取事件，可能得到补贴、支付费用或直接移动到另一格。',
  jail: '正常走到这里只是探访，下回合可以照常掷骰。',
  go_to_jail: '立即前往看守所，下回合停留一次。',
  rest: '在公园里补给，获得 1 张航海券，已满则不再增加。',
  tax: '到达时自动扣除 ' + money(cell.value?.amount) + '，现金不够支付会破产。',
  bonus: '到达时立即获得 ' + money(cell.value?.amount) + ' 现金。',
}))
</script>

<template>
  <BaseModal :title="cell?.name ?? '环城玩法'" @close="$emit('close')">
    <div v-if="cell" class="property-card">
      <div class="feature" :style="{ '--tint': cell.color }">
        <i class="fortune-landmark" :style="landmark(cell)" />
        <div v-if="cell.type === 'property'">
          <strong>{{ cell.groupLabel }} · {{ cell.ownerName ?? '待售' }}</strong>
          <span>地价 {{ money(cell.price) }} · {{ cell.ownerId ? '当前' : '基础' }}租金 {{ money(cell.rent) }}</span>
          <span>每次升级 {{ money(cell.upgradeCost) }}</span>
        </div>
        <div v-else>
          <strong>{{ cellLabel(cell, view.passStartBonus) }}</strong>
          <span>{{ descriptions[cell.type] }}</span>
        </div>
      </div>
      <template v-if="cell.type === 'property'">
        <p v-if="cell.boosted">推广中，当前租金和下方租金都已包含下一次收租的 50% 加成。</p>
        <h3>同色街区</h3>
        <div class="pair">
          <button
            v-for="lot in district(view.board, cell)" :key="lot.index"
            type="button" :aria-pressed="cell.index === lot.index" @click="$emit('inspect', lot.index)"
          >
            <strong>{{ lot.name }}</strong>
            <span>{{ lot.ownerName ?? '待售' }} · {{ cellLabel(lot, view.passStartBonus) }}</span>
          </button>
        </div>
        <template v-if="cell.setRents">
          <h3>成套后的租金</h3>
          <div class="rents">
            <span v-for="(rent, level) in cell.setRents" :key="level" :class="{ current: cell.groupComplete && cell.houses === level }">
              {{ level ? level + ' 级' : '未建设' }}<b>{{ money(rent) }}</b>
            </span>
          </div>
          <p>成套后基础租金翻倍，升到 1 级时租金不变，从 2 级起继续增加。</p>
        </template>
      </template>
      <p v-if="visitors">停留在这里的玩家有 {{ visitors }}。</p>
    </div>
    <div v-else class="guide">
      <h3>环城一圈</h3>
      <p>从右下角出发，沿顺时针方向前进。每次经过起点领取 {{ money(view.passStartBonus) }}。选「落点」可看本次掷骰的落点概率。</p>
      <h3>航海券</h3>
      <p>开局每人 2 张，经过起点或停在中央公园可补 1 张，最多存 {{ view.maxTickets }} 张。每回合移动前可用 1 张。在看守所停留时不能用券或卖地。</p>
      <p>「定向航行」代替掷骰，自选前进 1–6 格。「交换位置」与对手互换后再掷骰，换位本身不结算。「免租护盾」免付本次移动的租金。「街区推广」让一处地产下次实收租金增加 50%，遇到免租时保留。</p>
      <h3>买地和收租</h3>
      <p>停在待售地块上可买地。其他玩家经过不付租金，停在上面才付。点地块看价格、业主和租金，地块上的数字徽章对应业主座号。</p>
      <h3>集齐同色街区</h3>
      <p>同色两块地都买下后，基础租金翻倍。再停到自己的地块上就能升级，最高 3 级。点资产榜上的玩家可查看其地产。</p>
      <h3>出售地产</h3>
      <p>移动前打开「航海券」即可卖地，不耗券。回收地价与建设投入的 70%，卖出的地块清空等级和推广。拆散街区后，其余地产保留等级，但要重新集齐才能继续升级。</p>
      <h3>如何获胜</h3>
      <p>现金不够支付费用就会破产。坚持到最后一人，或在 {{ view.maxRounds }} 回合结束时拥有最高净资产即可获胜。净资产包括现金、地价和升级投入。</p>
    </div>
  </BaseModal>
</template>

<style scoped>
.property-card, .guide { text-align: left; font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }
h3 { font-size: 15px; margin: 16px 0 6px; }
p { color: var(--text-soft); margin: 6px 0 0; }
.feature { display: flex; align-items: center; gap: 16px; padding: 16px; background: color-mix(in srgb, var(--tint, #64c3c9) 18%, var(--surface-inset)); border-radius: 14px; }
.feature i { width: 23%; }
.feature strong { display: block; font-size: 17px; }
.feature span { display: block; font-size: 13px; color: var(--text-soft); }
.pair, .rents { display: flex; gap: 8px; }
.pair button, .rents span { flex: 1; min-width: 0; display: grid; text-align: center; align-content: center; padding: 10px 2px; font-size: 12px; background: var(--surface-inset); border: 1px solid var(--line); border-radius: 10px; }
.pair button { cursor: pointer; }
.pair strong, .rents b { font-size: 14px; }
.pair [aria-pressed=true], .rents .current { color: var(--accent); border-color: var(--accent); }
.property-card p { font-size: 13px; margin-top: 10px; }
</style>
