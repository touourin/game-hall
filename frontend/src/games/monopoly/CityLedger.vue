<script setup lang="ts">
import { computed, ref } from 'vue'
import { Building2, ChevronRight, Trophy, Wallet } from '@lucide/vue'
import GameHistoryPanel from '../shared/history/GameHistoryPanel.vue'
import { district, landmark, money, sprite, type MonopolyView } from './city'

const props = defineProps<{ view: MonopolyView, selfId: string, spectator: boolean, finished: boolean }>()
defineEmits<{ inspect: [index: number] }>()
const selected = ref(props.selfId)
const player = computed(() => props.view.players.find(p => p.id === selected.value))
const ranking = computed(() => props.view.standings.flatMap(
  entry => props.view.players.filter(p => p.id === entry.playerId),
))
const groups = computed(() => {
  const board = props.view.board
  return board.filter((cell, i) => cell.group && board.findIndex(c => c.group === cell.group) === i)
    .map(cell => {
      const pair = district(board, cell)
      const owned = pair.filter(lot => lot.ownerId === selected.value)
      return { cell, pair, owned }
    })
})
</script>

<template>
  <aside class="fortune-sidebar">
    <section class="ranking">
      <header><Trophy />资产排名<small>按净资产排序</small></header>
      <ol>
        <li v-for="(p, i) in ranking" :key="p.id">
          <button
            type="button"
            class="investor"
            :class="{ active: p.isCurrent && !finished, bankrupt: p.bankrupt }"
            :style="{ '--player': p.color }"
            :aria-pressed="p.id === selected"
            :aria-label="'查看' + p.name + '的地产，净资产' + money(p.netWorth) + '，现金' + money(p.cash)"
            @click="selected = p.id"
          >
            <span class="portrait" :title="'座位 ' + (p.seat + 1)">
              <i class="fortune-pawn" :style="sprite(p.seat, 2)" />
              <b>{{ p.seat + 1 }}</b>
            </span>
            <span class="name">
              <strong :title="p.name">{{ p.name }}</strong>
              <small v-if="p.id === selfId">{{ spectator ? '视角' : '你' }}</small>
              <em v-if="p.bankrupt">已破产</em>
              <em v-else-if="p.jailedTurns && !finished">看守所</em>
              <em v-else-if="p.isCurrent && !finished">行动中</em>
            </span>
            <b class="worth">{{ money(p.netWorth) }}</b>
            <span class="cash"><Wallet />{{ money(p.cash) }}</span>
            <span class="holdings"><Building2 />{{ p.propertyCount }} 处<ChevronRight /></span>
            <span class="rank">{{ i + 1 }}</span>
          </button>
        </li>
      </ol>
    </section>
    <section class="estates">
      <header>
        <Building2 />
        <strong>{{ !spectator && selected === selfId ? '我的' : player?.name + '的' }}地产</strong>
        <small><template v-if="player?.tickets !== undefined">航海券 {{ player.tickets }} · </template>{{ player?.propertyCount }} / {{ view.board.filter(cell => cell.group).length }} 处</small>
      </header>
      <div class="groups">
        <button
          v-for="{ cell, pair, owned } in groups"
          :key="cell.group"
          type="button"
          :class="{ collected: owned.length > 0 }"
          :style="{ '--district': cell.color }"
          :title="cell.groupLabel + ' · ' + pair.map(c => c.name).join('、')"
          :aria-label="cell.groupLabel + '，已持有 ' + owned.length + ' 处'"
          @click="$emit('inspect', (owned[0] ?? cell).index)"
        >
          <i class="fortune-landmark" :style="landmark(cell)" />
          <span>{{ cell.groupLabel }}</span>
          <b><i v-for="lot in pair" :key="lot.index" :class="{ filled: lot.ownerId === selected }" /></b>
        </button>
      </div>
    </section>
    <GameHistoryPanel
      class="fortune-history"
      :class="{ opening: view.history.length === 1 }"
      title="城市动态"
      :entries="view.history"
      :count-label="'最近 ' + view.history.length + ' 条'"
      open
    />
  </aside>
</template>

<style scoped>
.fortune-sidebar {
  align-self: stretch;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(10px, 1cqi, 16px);
  container: ledger / inline-size;
}
.fortune-sidebar > section, .fortune-history {
  background: linear-gradient(130deg, var(--surface-raised), var(--surface-primary) 70%);
  border: 1px solid var(--line);
  border-radius: 5cqi;
  padding: 4.2cqi;
  box-shadow: inset 0 1px var(--metal-edge), var(--shadow-contact);
}
header, .fortune-history :deep(summary) {
  display: flex;
  align-items: center;
  gap: 2cqi;
  color: var(--text);
  font-size: 4.32cqi;
  font-weight: 850;
  margin-bottom: 3.5cqi;
}
header svg, .fortune-history :deep(summary svg) {
  width: 1.23em;
  height: 1.23em;
  color: var(--accent);
}
header small, .fortune-history :deep(summary small) {
  margin-left: auto;
  color: var(--muted);
  font-size: 3.02cqi;
  font-weight: 580;
  white-space: nowrap;
}
header strong, .name strong { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
ol { display: grid; gap: 2cqi; list-style: none; margin: 0; padding: 0; }
li { min-width: 0; }
button { cursor: pointer; border: 0; }
.investor {
  position: relative;
  width: 100%;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: "portrait name worth" "portrait cash holdings";
  align-items: center;
  gap: 1cqi 2cqi;
  text-align: left;
  background: linear-gradient(115deg, color-mix(in srgb, var(--player) 12%, var(--surface-inset)), var(--surface-inset));
  border: 1px solid var(--line);
  border-radius: 3.5cqi;
  padding: 2.44cqi 3cqi 2.44cqi 6.4cqi;
}
.investor.active {
  border-color: var(--player);
  background: linear-gradient(105deg, color-mix(in srgb, var(--player) 23%, var(--surface-primary)), var(--surface-inset));
  box-shadow: inset 0 0 0 .22cqi var(--player), 0 3px 14px color-mix(in srgb, var(--player) 9%, transparent);
}
.bankrupt { filter: grayscale(.94); opacity: .72; }
.rank { position: absolute; top: 50%; left: 2.28cqi; transform: translateY(-50%); font-size: 3.4cqi; font-weight: 900; color: var(--muted); }
li:first-child .rank { color: var(--accent); }
.portrait { grid-area: portrait; position: relative; display: flex; }
.portrait i { width: 13.6cqi; filter: drop-shadow(0 2px 3px #03193133); }
.portrait b {
  position: absolute;
  bottom: -.4cqi;
  right: -.35cqi;
  display: grid;
  place-items: center;
  width: 4.64cqi;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid white;
  color: #142439;
  background: var(--player);
  font-size: 2.8cqi;
  font-weight: 900;
}
.name, .cash, .holdings { display: flex; align-items: center; gap: 1.16cqi; }
.name { grid-area: name; font-size: 3.76cqi; }
.name small, .name em { font-size: 2.68cqi; line-height: 1.62; font-style: normal; font-weight: 800; padding: 0 1.1cqi; background: var(--surface-muted); border-radius: 1.25cqi; white-space: nowrap; }
.name em { color: #112539; background: var(--player); }
.worth { grid-area: worth; text-align: right; font-size: 4.22cqi; letter-spacing: -.02em; }
.cash, .holdings { font-size: 3.21cqi; color: var(--muted); font-weight: 640; }
.cash { grid-area: cash; }
.holdings { grid-area: holdings; justify-self: end; }
.cash svg, .holdings svg { width: 1.12em; height: 1.12em; }
.investor[aria-pressed=true] .holdings { color: var(--accent); }
.groups { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1.2cqi; }
.groups button { display: grid; justify-items: center; gap: 1.4cqi; background: none; padding: 0; font-size: 2.77cqi; color: var(--muted); }
.groups .fortune-landmark { width: 9.2cqi; }
.groups b { display: flex; gap: 2px; width: 85%; }
.groups b i { flex: 1; height: 1.3cqi; border-radius: 1cqi; background: color-mix(in srgb, var(--district) 25%, var(--surface-inset)); }
.groups b .filled { background: var(--district); box-shadow: 0 0 5px color-mix(in srgb, var(--district) 66%, transparent); }
.groups .collected { color: var(--text); font-weight: 800; }
.fortune-history[open] { position: relative; flex: 1; min-height: 112px; overflow: hidden; }
.fortune-history.opening[open]::before {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: min(58%, 33cqi);
  background: url('./skyline.webp') center bottom / cover;
  mask-image: linear-gradient(transparent, #000 64%);
  opacity: .85;
  pointer-events: none;
}
.fortune-history :deep(summary) { margin-bottom: 0; }
.fortune-history :deep(ol) { position: absolute; inset: 13cqi 4cqi 3.6cqi; max-height: none; display: block; padding-left: 3px; scrollbar-width: thin; }
.fortune-history :deep(li) { font-size: 3.38cqi; line-height: 1.52; padding: .7cqi 0 2.4cqi 3.7cqi; color: var(--muted); }
.fortune-history :deep(li:first-child) { color: var(--text); font-weight: 650; }
.fortune-history :deep(li::before) { top: 2.55cqi; }
@media (hover: hover) {
  .investor:hover { border-color: var(--player); }
  .groups button:hover { transform: translateY(-2px); color: var(--text); }
}
@container ledger (min-width: 470px) {
  .fortune-sidebar > section, .fortune-history { padding: 14px; border-radius: 18px; }
  header, .fortune-history :deep(summary) { font-size: 16px; margin-bottom: 12px; }
  header small, .fortune-history :deep(summary small) { font-size: 12px; }
  ol { grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; }
  .investor { padding: 8px 10px 8px 18px; gap: 4px; border-radius: 10px; }
  .rank { font-size: 12px; left: 6px; }
  .portrait i { width: 43px; }
  .portrait b { width: 15px; font-size: 9px; }
  .name, .worth { font-size: 13px; }
  .name small, .name em { font-size: 10px; padding: 0 3px; }
  .cash, .holdings { font-size: 11px; }
  .groups button { font-size: 12px; gap: 6px; }
  .groups .fortune-landmark { width: 40px; }
  .groups b i { height: 5px; }
  .fortune-history :deep(ol) { inset: 43px 14px 14px; }
  .fortune-history :deep(li) { padding: 3px 0 5px 12px; font-size: 13px; }
  .fortune-history :deep(li::before) { top: 10px; }
}
@media (max-width: 906px) {
  .fortune-history[open] { min-height: 170px; }
}
/* Keep the four players together below the board on narrow screens. */
@media (max-width: 485px) {
  .ranking { padding: 3.4cqi; }
  ol { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.7cqi; }
  .investor {
    grid-template-areas: "portrait name name" "portrait worth holdings" "portrait cash cash";
    gap: .7cqi .9cqi;
    padding: 2cqi 1.65cqi 2cqi .6cqi;
  }
  .portrait i { width: 11cqi; }
  .portrait b { width: 4cqi; bottom: -1cqi; }
  .name { gap: .75cqi; font-size: max(3.26cqi, 11px); }
  .name small, .name em { font-size: 2.65cqi; padding: 0 .6cqi; }
  .rank { display: none; }
  .worth { text-align: left; font-size: 3.7cqi; }
  .cash, .holdings { font-size: max(2.78cqi, 9.5px); gap: .6cqi; }
  .holdings svg:last-child { display: none; }
  .groups .fortune-landmark { width: 8.3cqi; }
}
@container ledger (min-width: 470px) and (max-width: 568px) {
  .name { gap: 2px; }
  .portrait i { width: 32px; }
  .name, .worth { font-size: 12px; }
}
</style>
