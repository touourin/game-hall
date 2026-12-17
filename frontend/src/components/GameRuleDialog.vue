<script setup lang="ts">
import type { ArcadeGameKey } from '../types/arcade'
import BaseModal from './ui/BaseModal.vue'
import GameRuleSettings from './GameRuleSettings.vue'

defineProps<{
  gameKey: ArcadeGameKey
  title: string
  closeLabel: string
  confirmLabel: string
  disabled?: boolean
  guest?: boolean
}>()
defineEmits<{ close: []; confirm: [] }>()
const draft = defineModel<Record<string, unknown>>({ required: true })
</script>

<template>
  <BaseModal :title="title" :close-label="closeLabel" panel-class="match-rule-modal adaptive-dialog"
    mobile-sheet @close="$emit('close')">
    <div class="match-rule-body adaptive-scroll-region">
      <slot />
      <GameRuleSettings v-model="draft" :game-key="gameKey" :guest-mode="guest" />
    </div>
    <template #footer>
      <span><slot name="note" /></span>
      <button type="button" data-ui-interaction="lift" :disabled="disabled" @click="$emit('confirm')">
        {{ confirmLabel }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
:global(.modal-card.match-rule-modal) {
  width: min(800px, 100%); display: flex; flex-direction: column; padding: 0;
  max-height: min(88dvh, 820px); background: var(--surface-primary); text-align: left; overflow: hidden;
}
:global(.modal-card.match-rule-modal > h2) { margin: 0; padding: 20px 60px 18px 22px; font-size: 20px; }
.match-rule-body {
  min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 20px;
  border-block: 1px solid var(--line);
}
:global(.modal-card.match-rule-modal > footer) {
  align-items: center; justify-content: space-between; margin: 0; padding: 14px 20px max(14px, env(safe-area-inset-bottom));
  background: var(--surface-primary); color: var(--muted); font-size: 13px;
}
:global(.modal-card.match-rule-modal > footer button) {
  min-width: 132px; min-height: 44px; border: 0; border-radius: var(--radius-control); font-size: 15px;
  color: var(--primary-text); background: var(--primary-start); font-weight: 640; cursor: pointer;
}
@media (max-width: 600px) {
  :global(.modal-card.match-rule-modal) { max-height: 93dvh; }
  :global(.modal-card.match-rule-modal > footer span) { display: none; }
  :global(.modal-card.match-rule-modal > footer button) { width: 100%; }
  .match-rule-body { padding: 14px; }
}
</style>
