<script setup lang="ts">
import BackNavigationButton from './BackNavigationButton.vue'

withDefaults(defineProps<{ backLabel?: string }>(), { backLabel: '返回游戏分类' })
defineEmits<{ back: [] }>()
</script>

<template>
  <header class="game-home-bar">
    <BackNavigationButton :label="backLabel" @click="$emit('back')" />
    <span>{{ backLabel }}</span>
    <div class="game-home-actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.game-home-bar { display: flex; align-items: center; gap: 12px; padding: 18px 0; }
.game-home-bar > span { color: var(--text-soft); font-size: 14px; }
.game-home-actions { margin-left: auto; display: flex; gap: 5px; }
.game-home-actions :deep(button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 42px;
  padding: 10px 11px;
  border: none;
  border-radius: 14px;
  background: none;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 550;
  cursor: pointer;
}
@media (hover: hover) {
  .game-home-actions :deep(button:hover) { background: var(--surface-soft); color: var(--accent); }
}
@container (max-width: 720px) {
  .game-home-bar { padding: 10px 0; gap: 7px; }
  .game-home-bar > span { display: none; }
  .game-home-actions :deep(button) { padding: 0 7px; gap: 4px; font-size: 12px; }
}
@container (max-width: 405px) {
  .game-home-actions :deep(button) { min-width: 42px; font-size: 0; gap: 0; }
  .game-home-actions :deep(button svg) { width: 19px; height: 19px; }
}
</style>
