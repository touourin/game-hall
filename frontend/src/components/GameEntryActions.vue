<script setup lang="ts">
import { appearance } from '../theme'
</script>

<template>
  <div class="match-mode-control" :class="appearance.id"><slot /></div>
</template>

<style scoped>
.match-mode-control { display: flex; gap: 12px; }
:slotted(button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 52px;
  padding: 0 26px;
  border: 1px solid #ffffff63;
  border-radius: 4px;
  font-size: 16px;
  font-weight: 630;
  white-space: nowrap;
  color: white;
  background: #332f3c55;
  backdrop-filter: blur(18px) saturate(1.25);
  cursor: pointer;
}
.lunar :slotted(button) {
  font-family: var(--display-font);
  font-weight: 800;
  letter-spacing: var(--title-spacing);
  border-radius: 2px;
}
:slotted(.match-primary-action) {
  border: 0;
  color: #30210d;
  background: linear-gradient(115deg, #e4b773, #ffebbf, #ebbf81);
  box-shadow: inset 0 0 0 4px #b8895255;
}
.console :slotted(.match-primary-action) {
  color: #22223b;
  background: #ffe36f;
  box-shadow: 0 3px #be742d, 0 5px #19132c;
}
@media (hover: hover) {
  :slotted(button:hover:not(:disabled)) { filter: brightness(1.08); }
}
@container (max-width: 720px) {
  .match-mode-control { gap: 9px; }
  :slotted(button) { min-height: 48px; padding: 0 12px; font-size: 15px; }
}
@container (max-width: 480px) {
  :slotted(button) { flex: 1; }
}
@container (max-width: 340px) {
  :slotted(button) { gap: 5px; padding-inline: 6px; }
}
</style>
