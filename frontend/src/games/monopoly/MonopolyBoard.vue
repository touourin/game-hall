<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BookOpen, Building2, CircleDollarSign, Dices, Flag, Hourglass, MapPin, Route, RotateCcw } from '@lucide/vue'
import { useArcadeStore } from '../../stores/arcade'
import type { ArcadeSnapshot } from '../../types/arcade'
import CityDice from './CityDice.vue'
import CityLedger from './CityLedger.vue'
import CityGuide from './CityGuide.vue'
import CityTactics from './CityTactics.vue'
import { boardPosition, cellLabel, decisionPreview, landingOdds, landmark, money, sprite } from './city'
import type { MonopolyCell, MonopolyView } from './city'
import { useCityMove } from './useCityMove'

const props = defineProps<{ snapshot: ArcadeSnapshot }>()
const arcade = useArcadeStore()
const game = computed(() => props.snapshot.game as unknown as MonopolyView)
const { view, moving, position, rolling } = useCityMove(game)
const inspecting = ref<number | 'rules' | null>(null)
const showOdds = ref(false)
const tacticsOpen = ref(false)
const spectator = computed(() => props.snapshot.viewer?.mode === 'spectator')
const finished = computed(() => props.snapshot.phase === 'finished')
const ready = computed(() => props.snapshot.rematchReadyPlayerIds.includes(props.snapshot.self.id))
const won = computed(() => props.snapshot.winnerPlayerIds.includes(props.snapshot.self.id))
const current = computed(() => view.value.players.find(player => player.id === view.value.currentPlayerId))
const myTurn = computed(() => !spectator.value && current.value?.id === props.snapshot.self.id)
const canPlay = computed(() => myTurn.value && props.snapshot.phase === 'playing' && !moving.value)
const choosing = computed(() => !finished.value && view.value.turnStage !== 'await_roll')
const upgrading = computed(() => view.value.turnStage === 'await_upgrade')
const preview = computed(() => choosing.value && current.value && view.value.currentCell
  ? decisionPreview(view.value, current.value, view.value.currentCell) : null)

const seats = computed(() => new Map(view.value.players.map(p => [p.id, p.seat + 1])))
const tokens = computed(() => view.value.board.map(cell => view.value.players.filter(player =>
  !player.bankrupt && (player.id === moving.value?.playerId ? position.value : player.position) === cell.index,
)))
const move = computed(() => moving.value ?? view.value.lastMove)
const dice = computed(() => move.value?.sailSteps ? null : move.value?.dice ?? view.value.lastRoll)
const total = computed(() => move.value?.sailSteps ?? dice.value?.reduce((sum, die) => sum + die, 0))
const odds = computed(() => showOdds.value && current.value
  ? landingOdds(current.value.position, view.value.board.length) : null)
const canPreview = computed(() => !moving.value && !finished.value && !choosing.value && !current.value?.jailedTurns)
const saleOnly = computed(() => view.value.legalActions.canSell && !view.value.legalActions.canUsePower)
watch([canPreview, () => game.value.turnNumber], () => {
  showOdds.value = false
  tacticsOpen.value = false
})
const notice = ref('')
watch(() => view.value.lastEvent, (event, _, onCleanup) => {
  // A purchase prompt already describes the landing. Keep a preceding chance
  // card visible if it sent the player to that property.
  const move = view.value.lastMove
  const detour = move && total.value && move.path.length > total.value + 1
  notice.value = choosing.value ? (detour ? view.value.history[0] : '') : event
  const timer = setTimeout(() => { notice.value = '' }, 3300)
  onCleanup(() => clearTimeout(timer))
})

function describe(cell: MonopolyCell) {
  const players = tokens.value[cell.index].map(player => player.name)
  const chance = odds.value?.get(cell.index)?.percent
  return [cell.name, cell.ownerName, cellLabel(cell, view.value.passStartBonus), chance, ...players]
    .filter(Boolean).join('，')
}

function submit(action: string) {
  if (!canPlay.value || arcade.busy) return
  showOdds.value = false
  void arcade.action(action)
}

function prepare(action: 'sell_property' | 'use_power', payload: Record<string, unknown>) {
  if (!canPlay.value || !canPreview.value || arcade.busy) return
  tacticsOpen.value = false
  showOdds.value = false
  void arcade.action(action, { ...payload, turnNumber: view.value.turnNumber })
}
</script>

<template>
  <section class="monopoly-shell" aria-label="大富翁城市棋盘">
    <div class="fortune-board-wrap">
      <div class="fortune-board" :class="{ forecasting: odds }">
        <button
          v-for="cell in view.board"
          :key="cell.index"
          type="button"
          class="fortune-cell"
          :class="[
            'cell-' + cell.type,
            { owned: cell.ownerId, complete: cell.groupComplete, occupied: tokens[cell.index].length,
              active: !finished && (position ?? current?.position) === cell.index,
              reachable: odds?.has(cell.index) },
          ]"
          :style="{ ...boardPosition(cell.index), '--district': cell.color, '--owner': cell.ownerColor ?? undefined }"
          :aria-label="describe(cell)"
          aria-haspopup="dialog"
          @click="inspecting = cell.index"
        >
          <span v-if="cell.ownerId && seats.has(cell.ownerId)" class="owner-mark" :title="cell.ownerName ?? undefined">
            {{ seats.get(cell.ownerId) }}
          </span>
          <span v-if="cell.houses" class="building-level">{{ cell.houses }}级</span>
          <span v-if="odds?.has(cell.index)" class="chance-label">
            <b>{{ odds.get(cell.index)?.percent }}</b>{{ odds.get(cell.index)?.steps }} 格
          </span>
          <span v-else-if="tokens[cell.index].length" class="cell-tokens" :data-count="tokens[cell.index].length">
            <i
              v-for="player in tokens[cell.index]"
              :key="player.id"
              class="fortune-pawn"
              :class="{ hopping: player.id === moving?.playerId }"
              :style="sprite(player.seat, 2)"
              :title="player.name"
            />
          </span>
          <i v-else class="fortune-landmark" :style="landmark(cell)" />
          <strong>{{ cell.name }}</strong>
          <small v-if="cell.ownerId" :class="{ boosted: cell.boosted }">{{ cell.boosted ? '↑' : '租' }}<span class="currency"> ¥</span>{{ cell.rent?.toLocaleString('zh-CN') }}</small>
          <small v-else>{{ cellLabel(cell, view.passStartBonus) }}</small>
        </button>

        <section class="fortune-center">
          <div class="sunlight" aria-hidden="true"><i /><i /><i /><i /><i /></div>
          <header class="board-tools">
            <span><Flag />第 {{ view.currentRound }} / {{ view.maxRounds }} 回合</span>
            <button v-if="canPreview" type="button" :aria-pressed="showOdds" @click="showOdds = !showOdds">
              <Route />{{ showOdds ? '收起' : '落点' }}
            </button>
            <button type="button" aria-haspopup="dialog" @click="inspecting = 'rules'"><BookOpen />玩法</button>
          </header>
          <Transition name="report">
            <div v-if="notice && !moving && !finished" :key="notice" class="report" role="status">
              {{ notice }}
            </div>
          </Transition>

          <div class="turn-console" :class="{ finale: finished && !moving }" aria-live="polite" aria-atomic="true">
            <template v-if="moving">
              <template v-if="moving.sailSteps">
                <i class="fortune-tool compass" />
                <strong class="turn-title">定向航行 {{ moving.sailSteps }} 格</strong>
              </template>
              <template v-else>
                <CityDice :values="dice" :rolling="rolling" />
                <strong class="turn-title">{{ rolling ? '掷骰中…' : '掷出 ' + total + ' 点' }}</strong>
              </template>
              <span class="location"><MapPin />{{ view.board[position!]?.name }}</span>
            </template>
            <template v-else-if="finished">
              <i class="fortune-landmark cup" />
              <strong class="turn-title">{{ !spectator && won ? '你赢了！' : '本局结束' }}</strong>
              <p class="outcome">{{ snapshot.winReason }}</p>
              <div v-if="!spectator && (snapshot.actions.canRestart || ready)" class="fortune-actions">
                <button
                  type="button" class="fortune-primary rematch" :disabled="ready || arcade.busy"
                  @click="arcade.restartGame"
                ><RotateCcw />{{ ready ? '等待其他玩家' : '准备再来一局' }}</button>
              </div>
              <span class="result-status">
                {{ snapshot.rematchReadyPlayerIds.length }} / {{ snapshot.players.length }} 人已准备
                · {{ snapshot.statsEligible === false ? '休闲局不计战绩' : '战绩已保存' }}
              </span>
            </template>
            <div v-else-if="preview && view.currentCell" class="decision">
              <div class="decision-heading">
                <i class="fortune-landmark" :style="landmark(view.currentCell)" />
                <div>
                  <small>{{ upgrading ? '升级至 ' + preview.level + ' 级' : preview.completes ? '买下即可成套' : view.currentCell.groupLabel + ' · 待售' }}</small>
                  <strong>{{ view.currentCell.name }}</strong>
                </div>
                <span v-if="dice" class="rolled"><Dices />{{ dice.join(' + ') }} = {{ total }}</span>
                <span v-else-if="move?.sailSteps" class="rolled"><Route />航行 {{ total }} 格</span>
              </div>
              <div class="estimate">
                <span>{{ upgrading ? '升级后租金' : '购后租金' }}
                  <b><template v-if="upgrading">{{ money(view.currentCell.rent) }} → </template>{{ money(preview.rent) }}</b>
                </span>
                <span>{{ upgrading ? '升级后现金' : '购后现金' }}<b>{{ money(preview.remaining) }}</b></span>
              </div>
              <div v-if="canPlay" class="fortune-actions">
                <button
                  v-if="upgrading ? view.legalActions.canDeclineUpgrade : view.legalActions.canDecline"
                  type="button" :disabled="arcade.busy"
                  @click="submit(upgrading ? 'decline_upgrade' : 'decline_property')"
                >{{ upgrading ? '保持现状' : '暂不购买' }}</button>
                <button
                  v-if="upgrading ? view.legalActions.canUpgrade : view.legalActions.canBuy"
                  type="button" class="fortune-primary" :disabled="arcade.busy"
                  @click="submit(upgrading ? 'upgrade_property' : 'buy_property')"
                >
                  <Building2 v-if="upgrading" /><CircleDollarSign v-else />
                  {{ upgrading ? '升级' : '购买' }} {{ money(preview.cost) }}
                </button>
              </div>
              <span v-else class="waiting">等待 {{ current?.name }} 决定</span>
            </div>
            <template v-else>
              <template v-if="odds">
                <strong class="turn-title">落点概率</strong>
                <p class="outcome">按两颗骰子的点数计算，不含机会卡移动</p>
              </template>
              <template v-else>
                <CityDice v-if="!current?.jailedTurns" :values="dice" :rolling="false" />
                <Hourglass v-else class="winner-cup" />
                <strong class="turn-title">{{ myTurn ? '轮到你了' : current?.name + '的回合' }}</strong>
              </template>
              <div v-if="canPlay && view.legalActions.canRoll" class="fortune-actions">
                <button type="button" class="fortune-primary roll" :disabled="arcade.busy" @click="submit('roll')">
                  <Hourglass v-if="current?.jailedTurns" /><Dices v-else />
                  {{ current?.jailedTurns ? '停留一回合' : view.powerUsed === 'shield' ? '免租掷骰' : '掷骰子' }}
                </button>
                <button v-if="canPreview && current?.tickets !== undefined" class="open-tactics" type="button"
                  aria-haspopup="dialog" :disabled="arcade.busy" @click="tacticsOpen = true">
                  <template v-if="saleOnly">
                    <i class="fortune-tool sale" />出售地产
                  </template>
                  <template v-else>
                    <i class="fortune-tool ticket" />航海券 · {{ current.tickets }}
                  </template>
                </button>
              </div>
              <span v-else class="waiting"><i />{{ current?.jailedTurns ? '等待结束停留' : '等待掷骰' }}</span>
              <span class="location"><MapPin />{{ view.currentCell?.name }}<b />现金 {{ money(current?.cash) }}</span>
            </template>
          </div>
        </section>
      </div>
    </div>

    <CityLedger
      :view="view"
      :self-id="snapshot.self.id"
      :spectator="spectator"
      :finished="finished"
      @inspect="inspecting = $event"
    />
    <CityTactics
      v-if="tacticsOpen && canPlay && canPreview && current"
      :view="view" :player="current" :busy="arcade.busy" :start-selling="saleOnly"
      @close="tacticsOpen = false" @prepare="prepare"
    />
    <CityGuide
      v-if="inspecting !== null"
      :view="view"
      :selection="inspecting"
      @inspect="inspecting = $event"
      @close="inspecting = null"
    />
  </section>
</template>

<style scoped src="./board.css"></style>

<style>
/* Keep the room controls aligned with the table at laptop and desktop heights. */
.arcade-room.arcade-room--immersive:has(.monopoly-shell) {
  position: relative;
  max-width: clamp(942px, calc(156dvh - 91px), 1330px);
  padding-top: calc(4px + env(safe-area-inset-top));
}
.arcade-room:has(.monopoly-shell) .room-page-header {
  background: linear-gradient(116deg, color-mix(in srgb, #28b3c6 16%, var(--surface-primary)), var(--surface-raised) 50%, var(--surface-primary));
  border-radius: 17px;
}
.arcade-room:has(.monopoly-shell) .room-page-copy { display: flex; align-items: center; gap: 17px; }
.arcade-room:has(.monopoly-shell) .room-page-copy > small {
  flex: 0 0 124px;
  height: 49px;
  background: url('./title.webp') center / contain no-repeat;
  color: transparent;
}
.arcade-room:has(.monopoly-shell) .room-page-title-row { min-width: 0; }
.arcade-room.arcade-room--immersive:has(.monopoly-shell) .room-page-title-row h1 {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  font-size: 20px;
}
/* The floating chat control would cover the last tile on portrait tablets. */
@media (min-width: 681px) {
  .arcade-room:has(.monopoly-shell) .room-page-actions { padding-right: 50px; }
  .arcade-room:has(.monopoly-shell) .arcade-chat-dock {
    position: absolute;
    inset: calc(24px + env(safe-area-inset-top)) calc(40px + env(safe-area-inset-right)) auto auto;
    width: 42px;
    min-height: 42px;
    justify-content: center;
    padding: 0;
    margin: 0;
    border-radius: 50%;
    border-color: var(--line);
    background: var(--surface-inset);
    box-shadow: var(--shadow-contact);
  }
  .arcade-room:has(.monopoly-shell) .arcade-chat-dock span { display: none; }
  .arcade-room:has(.monopoly-shell) .arcade-chat-dock b { position: absolute; top: -4px; right: -4px; }
}
@media (max-width: 680px) {
  .arcade-room:has(.monopoly-shell) .arcade-chat-dock { position: static; justify-content: center; }
}
@media (max-width: 950px) {
  .arcade-room:has(.monopoly-shell) .room-record-action span { display: none; }
  .arcade-room:has(.monopoly-shell) .room-record-action { min-width: 0; width: 40px; flex: none; padding: 0; border-radius: 50%; }
}
@media (max-width: 680px) {
  .arcade-room.arcade-room--immersive:has(.monopoly-shell) .room-page-header {
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 6px;
    margin-inline: -10px;
    padding: 6px;
  }
  .arcade-room:has(.monopoly-shell) .room-page-copy { display: block; }
  .arcade-room:has(.monopoly-shell) .room-page-copy > small { height: 26px; background-position: left; }
  .arcade-room.arcade-room--immersive:has(.monopoly-shell) .room-page-title-row h1 { font-size: 13px; }
  .arcade-room:has(.monopoly-shell) .room-page-actions { grid-column: auto; gap: 3px; }
  .arcade-room:has(.monopoly-shell) .room-page-actions > button { min-width: 0; width: 34px; height: 38px; min-height: 38px; }
}
.fortune-landmark, .fortune-pawn {
  --extra-landmarks: url('./city-extras.webp');
  display: inline-block;
  aspect-ratio: 1;
  flex: none;
  pointer-events: none;
  background: url('./landmarks.webp') no-repeat 0 0 / 400% 400%;
}
.fortune-pawn { background-image: url('./pawns.webp'); background-size: 200% 200%; }
.fortune-tool {
  display: inline-block;
  flex: none;
  aspect-ratio: 1;
  background: url('./tactics.webp') no-repeat 0 0 / 300% 200%;
}
.fortune-tool.ticket { background-position: 100% 100%; }
.fortune-tool.sale { background-position: 50% 100%; }
</style>
