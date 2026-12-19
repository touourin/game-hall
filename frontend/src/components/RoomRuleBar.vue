<script setup lang="ts">
import { computed } from 'vue'
import { Settings2 } from '@lucide/vue'
import { gameRuleLabels } from '../gameRules'
import type { ArcadeSnapshot } from '../types/arcade'

const props = defineProps<{ snapshot: ArcadeSnapshot; casualNotice?: string }>()
const emit = defineEmits<{ edit: [] }>()
const isLobby = computed(() => props.snapshot.phase === 'lobby')
const retentionLabel = computed(() => {
  if (isLobby.value) return '全员离线后保留 3 分钟'
  if (props.snapshot.phase === 'finished') return '全员离线后保留 1 分钟'
  return '掉线保护 10 分钟'
})
const labels = computed(() => [
  ...gameRuleLabels(props.snapshot.gameKey, props.snapshot.options),
  props.snapshot.options.allowSpectators === false ? '关闭观战' : '允许第一人称观战',
  retentionLabel.value,
])
</script>

<template>
  <section class="room-rule-bar" :class="isLobby ? 'lobby-rules' : 'surface'" aria-label="房间规则">
    <h2 v-if="isLobby">房间规则</h2>
    <div class="room-rule-labels">
      <template v-if="isLobby">{{ labels.join(' · ') }}</template>
      <template v-else>
        <Settings2 :size="18" />
        <span v-for="label in labels" :key="label">{{ label }}</span>
      </template>
    </div>
    <div class="room-rule-actions">
      <slot />
      <button v-if="snapshot.actions.canEditRules" type="button" data-ui-interaction="choice" @click="emit('edit')">
        {{ snapshot.phase === 'finished' ? '修改下局规则' : '修改规则' }}
      </button>
    </div>
    <p v-if="isLobby && casualNotice" role="status" class="lobby-guests">{{ casualNotice }}</p>
    <p v-else-if="isLobby && (snapshot.statsEligible === false || snapshot.options.allowGuests)" role="status" class="lobby-guests">
      {{ snapshot.statsEligible === false ? '已有游客加入，本局所有玩家均不计战绩。' : '若有游客参与开局，所有玩家均不计战绩。' }}
    </p>
  </section>
</template>

<style scoped>
.room-rule-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: -12px 0 24px; padding: 11px 13px; }
.room-rule-bar > div { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
.room-rule-bar svg { flex: 0 0 auto; color: var(--accent); }
.room-rule-bar span { border: 1px solid var(--line); border-radius: 999px; padding: 5px 9px; color: var(--muted); background: var(--control-surface), var(--surface-inset); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--panel-highlight) 24%, transparent); font-size: 9px; }
.room-rule-actions { flex: 0 0 auto; display: flex; gap: 8px; }
.room-rule-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; border: 1px solid color-mix(in srgb, var(--accent) 38%, var(--line)); border-radius: 10px; padding: 0 11px; color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); font-weight: 850; }
@media (max-width: 620px), (orientation: landscape) and (max-height: 600px) and (max-width: 980px) {
  .room-rule-bar { align-items: stretch; flex-direction: column; }
  .room-rule-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); }
  .room-rule-actions button { width: 100%; }
}

h2 { margin: 0; font: 750 17px var(--display-font); letter-spacing: var(--title-spacing); }
.room-rule-bar.lobby-rules {
  display: grid;
  align-content: start;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 8px;
  padding: 12px 22px 18px;
  margin: 0;
  border-radius: 22px;
  background: var(--surface);
}
.lobby-rules .room-rule-actions {
  grid-column: 2;
  grid-row: 1;
  justify-content: end;
}
.lobby-rules .room-rule-actions button {
  padding: 0;
  background: none;
  border: none;
  width: auto;
  min-height: 40px;
  font-weight: 550;
  font-size: 13px;
}
.lobby-rules .room-rule-labels {
  grid-column: 1 / -1;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 1.65;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.lobby-guests { grid-column: 1 / -1; color: var(--muted); font-size: 12px; line-height: 1.5; margin: 4px 0 0; }
@media (max-width: 849px) {
  h2 { font-size: 16px; }
  .room-rule-bar.lobby-rules { padding: 9px 16px 15px; gap: 5px; }
}
</style>
