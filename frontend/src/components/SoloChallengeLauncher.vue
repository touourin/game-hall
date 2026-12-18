<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Play, Settings2 } from '@lucide/vue'
import { gameRegistration } from '../game-platform/registry'
import { gameRuleLabels } from '../gameRules'
import type { GameCatalogItem } from '../types/arcade'
import GameEntryHero from './GameEntryHero.vue'
import GameEntryActions from './GameEntryActions.vue'
import GameRuleDialog from './GameRuleDialog.vue'

const props = defineProps<{
  game: GameCatalogItem
  disabled?: boolean
  roomHint?: string
  guest?: boolean
}>()

const emit = defineEmits<{ start: [] }>()
const rules = defineModel<Record<string, unknown>>({ required: true })
const draft = ref<Record<string, unknown> | null>(null)
const presentation = computed(() => gameRegistration(props.game.key)?.presentation.solo)
const challenge = computed(() => presentation.value?.content(rules.value))
const highlights = computed(() => challenge.value?.features ?? gameRuleLabels(props.game.key, rules.value))

function saveRules() {
  if (!draft.value) return
  rules.value = draft.value
  draft.value = null
}
</script>

<template>
  <section class="solo-launcher">
    <GameEntryHero :game="game" :description="challenge?.title ?? game.description">
      <template #category>
        <span class="solo-protocol">
          <span v-if="presentation" data-testid="solo-challenge-icon" aria-hidden="true">
            <component :is="presentation.icon" :size="17" />
          </span>
          <b>单人挑战</b>
        </span>
      </template>
      <ul v-if="highlights.length" class="highlights" aria-label="玩法要点">
        <li v-for="label in highlights" :key="label">{{ label }}</li>
      </ul>
      <form @submit.prevent="!disabled && emit('start')">
        <GameEntryActions>
          <button type="submit" class="solo-start-button match-primary-action" :disabled="disabled" data-ui-interaction="lift">
            <Play :size="17" fill="currentColor" aria-hidden="true" />{{ challenge?.button ?? '开始挑战' }}
          </button>
          <button v-if="presentation?.hasRuleSettings" type="button" aria-haspopup="dialog" @click="draft = { ...rules }">
            <Settings2 :size="18" aria-hidden="true" />挑战设置
          </button>
        </GameEntryActions>
        <p v-if="roomHint" class="room-hint">{{ roomHint }}</p>
      </form>
    </GameEntryHero>

    <div v-if="challenge" class="challenge-info">
      <dl>
        <div v-for="metric in challenge.metrics" :key="metric.label">
          <dt>{{ metric.label }}</dt><dd>{{ metric.value }}</dd>
        </div>
      </dl>
      <details>
        <summary>玩法说明<ChevronRight :size="16" aria-hidden="true" /></summary>
        <p>{{ challenge.description }}</p>
        <ol aria-label="挑战流程">
          <li v-for="stage in challenge.stages" :key="stage">{{ stage }}</li>
        </ol>
        <p>{{ guest ? '游客挑战不计入个人战绩和排行榜。' : challenge.recordNote }}</p>
      </details>
    </div>

    <GameRuleDialog
      v-if="draft"
      v-model="draft"
      :game-key="game.key"
      :guest="guest"
      :title="game.name + '挑战设置'"
      close-label="关闭挑战设置"
      confirm-label="保存设置"
      @close="draft = null"
      @confirm="saveRules"
    />
  </section>
</template>

<style scoped>
.solo-launcher { margin-bottom: 22px; }
.solo-protocol, .solo-protocol > span { display: flex; align-items: center; gap: 7px; }
.highlights, ol {
  display: flex;
  flex-wrap: wrap;
  gap: 7px 14px;
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
}
.highlights { color: #ffe3a9; font-size: 14px; font-weight: 600; }
li { display: flex; align-items: center; gap: 8px; }
li::before { content: ''; width: 5px; height: 5px; transform: rotate(45deg); background: currentColor; }
.console li::before { transform: none; }
form { margin-top: clamp(26px, 3.4cqw, 44px); }
.room-hint { margin: 16px 0 0; font-size: 14px; line-height: 1.5; }
.challenge-info {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 18px;
  border-bottom: 1px solid var(--line);
  padding: 20px 0;
}
dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; }
dl div + div { border-left: 1px solid var(--line); padding-left: 12%; }
dt { color: var(--muted); font-size: 13px; }
dd { margin: 5px 0 0; font-size: 18px; font-weight: 650; font-variant-numeric: tabular-nums; }
details { color: var(--text-soft); line-height: 1.6; font-size: 14px; }
details[open] { grid-column: 1 / -1; }
summary { cursor: pointer; display: flex; align-items: center; gap: 8px; min-height: 44px; color: var(--accent); }
summary::-webkit-details-marker { display: none; }
details[open] svg { transform: rotate(90deg); }
@container (max-width: 720px) {
  .highlights { font-size: 13px; gap: 6px 12px; margin-top: 13px; }
  form { margin-top: 20px; }
  .challenge-info { grid-template-columns: 1fr; gap: 8px; padding: 16px 0 0; }
  dd { font-size: 15px; }
  dt, .room-hint { font-size: 12px; }
}
@container (max-width: 480px) {
  .highlights:has(> li:nth-child(4):last-child) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .highlights li { overflow-wrap: anywhere; }
  .highlights li::before { flex-shrink: 0; }
}
@container (max-width: 380px) {
  .solo-start-button svg { display: none; }
}
</style>
