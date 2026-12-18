<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Ellipsis } from '@lucide/vue'
import type { RoomArtwork } from '../roomArtwork'

defineProps<{ title: string; eyebrow: string; artwork: RoomArtwork }>()
const menu = ref<HTMLDetailsElement | null>(null)

function dismiss(event: Event) {
  const panel = menu.value
  if (panel?.open && !panel.contains(event.target as Node)) panel.open = false
}

function closeMenu() {
  if (!menu.value?.open) return
  menu.value.open = false
  menu.value.querySelector('summary')?.focus()
}

onMounted(() => {
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <header class="lobby-header">
    <div class="lobby-art"><img v-bind="artwork" alt="" fetchpriority="high" /></div>
    <div class="lobby-nav">
      <div class="room-page-navigation"><slot name="navigation" /></div>
      <span>{{ eyebrow }}</span>
      <div class="lobby-tools"><slot name="tools" /></div>
      <details ref="menu" class="lobby-menu" @keydown.esc="closeMenu">
        <summary aria-label="更多房间操作"><Ellipsis :size="22" /></summary>
        <div class="room-page-actions" @click="closeMenu">
          <slot name="actions" />
        </div>
      </details>
    </div>
    <div class="lobby-identity">
      <h1>{{ title }}</h1>
      <slot name="invite" />
    </div>
  </header>
</template>

<style scoped>
.lobby-header { display: contents; }
.lobby-art {
  position: relative;
  grid-column: 1 / -1;
  grid-row: 1 / 5;
  min-width: 0;
  pointer-events: none;
}
.lobby-art img, .lobby-art::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-panel);
  object-fit: cover;
  object-position: 67% 35%;
}
.lobby-art::after {
  content: '';
  background: linear-gradient(95deg, #040d1cee 0%, #060c1cc7 38%, #080f2280 100%),
              linear-gradient(transparent 46%, #060c1c 97%);
}
.lobby-identity, .lobby-nav { min-width: 0; color: #fff; }
.lobby-identity { grid-area: identity; padding: 0 0 0 var(--lobby-inset); align-self: end; }
.lobby-nav { grid-area: nav; padding: 14px var(--lobby-inset) 0; z-index: 3; }
:root[data-theme="console"] .lobby-art img { image-rendering: pixelated; }
:root[data-theme="console"] .lobby-art::after {
  background: linear-gradient(#1b194b66, #eeeff7e8 54%, #eeeff7 88%), linear-gradient(105deg, #14153799, transparent 78%);
  box-shadow: inset 0 -3px #bac0d6;
}
:root[data-theme="console"] .lobby-nav { text-shadow: 1px 1px #14152c; }
:root[data-theme="console"] .lobby-identity :deep(.invite-link-actions button) {
  background: #252644;
  color: white;
  border-radius: 10px;
  box-shadow: 0 3px #0e0f25;
}
:root[data-theme="console"] .lobby-identity :deep(.invite-link-actions button:first-child) {
  color: #251749;
  background: #ffe171;
}
.lobby-nav, .lobby-tools { display: flex; align-items: center; gap: 8px; }
.lobby-nav, .lobby-identity { position: relative; }
.lobby-nav > span {
  flex: 1;
  min-width: 0;
  margin-left: 6px;
  font-size: 14px;
  font-weight: 550;
  color: #fffffff0;
  text-shadow: 0 1px 6px #0009;
}
.room-page-navigation > :deep(button), .lobby-tools > :deep(button), .lobby-menu summary {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: 1px solid #ffffff29;
  background: #0b13234a;
  box-shadow: none;
  backdrop-filter: blur(18px);
  color: #fff;
  cursor: pointer;
}
.lobby-menu { position: relative; }
.lobby-menu summary { list-style: none; }
.lobby-menu summary::-webkit-details-marker { display: none; }
.lobby-menu[open] summary { background: #ffffff50; }
.room-page-actions {
  z-index: 10;
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  display: grid;
  width: 204px;
  padding: 7px;
  background: var(--surface-elevated);
  border: 1px solid var(--line);
  border-radius: 19px;
  box-shadow: 0 15px 50px #0004;
}
.room-page-actions > :deep(button) {
  justify-content: flex-start;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  border: none;
  box-shadow: none;
  color: var(--text);
  background: transparent;
  font-size: 14px;
  font-weight: 550;
  gap: 12px;
}
.room-page-actions > :deep(button:hover) { background: var(--surface-inset); }
.room-page-actions > :deep(.dissolve-room-trigger) { color: var(--danger, #df6471); }
h1 {
  margin: 0 0 20px;
  font-family: var(--display-font);
  font-size: clamp(29px, 3.9cqw, 46px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: var(--title-spacing);
  text-shadow: 0 2px 14px #0009;
  overflow-wrap: anywhere;
}
@media (max-width: 849px) {
  .lobby-art { grid-row: 1 / 3; }
  .lobby-art img { object-position: 70% 22%; }
  .lobby-art::after, :root[data-theme="console"] .lobby-art::after {
    background: linear-gradient(95deg, #060d1bd9, transparent), linear-gradient(0deg, #060d1b88, transparent 66%);
  }
  .lobby-nav, .lobby-tools { gap: 5px; }
  .lobby-nav > span { font-size: 12px; line-height: 1.5; text-wrap: balance; }
  .lobby-identity { padding: 4px 10px 16px; }
  h1 { margin-bottom: 12px; font-size: clamp(23px, 6cqw, 32px); }
}
</style>
