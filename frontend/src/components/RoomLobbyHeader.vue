<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Ellipsis } from '@lucide/vue'

defineProps<{ title: string; eyebrow: string; artwork: string }>()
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
    <div class="lobby-art"><img :src="artwork" alt="" fetchpriority="high" /></div>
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
.lobby-header {
  position: relative;
  border-radius: 26px;
  padding: 18px 22px 30px;
  background: #101b2d;
}
.lobby-art, .lobby-art img, .lobby-art::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  object-fit: cover;
  object-position: 67% 29%;
  pointer-events: none;
}
.lobby-art::after {
  content: '';
  background: linear-gradient(100deg, #07101fb8, #07101f7a 41%, transparent 71%);
  box-shadow: inset 0 0 0 1px #ffffff14;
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
.lobby-identity { padding-left: 12px; }
h1 {
  max-width: 64%;
  margin: 25px 0 20px;
  font-size: clamp(31px, 4.2cqw, 48px);
  font-weight: 720;
  line-height: 1.15;
  letter-spacing: -.035em;
  color: #fff;
  text-shadow: 0 2px 14px #0004;
  overflow-wrap: anywhere;
}
@container (max-width: 620px) {
  .lobby-header { border-radius: 20px; padding: 12px 12px 18px; }
  .lobby-nav, .lobby-tools { gap: 5px; }
  .lobby-nav > span { margin-left: 3px; font-size: 12px; line-height: 1.5; text-wrap: balance; }
  .lobby-identity { padding-left: 2px; }
  .lobby-art { overflow: hidden; }
  .lobby-art img { width: 120%; left: -20%; object-position: right 4%; }
  .lobby-art::after { background: linear-gradient(90deg, #060d1b99, #060d1b12), linear-gradient(0deg, #060d1ba8, transparent 60%); }
  h1 { max-width: 85%; margin: 22px 0 16px; font-size: clamp(26px, 7cqw, 34px); }
}
</style>
