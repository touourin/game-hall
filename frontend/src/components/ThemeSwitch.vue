<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'
import { applyTheme, currentTheme } from '../theme'

defineProps<{ compact?: boolean }>()
const options = [
  { id: 'graphite', label: '石墨黑', icon: Moon },
  { id: 'pearl', label: '雾白', icon: Sun },
] as const
</script>

<template>
  <button
    v-if="compact" class="theme-toggle" type="button"
    :title="currentTheme === 'pearl' ? '切换到石墨黑' : '切换到雾白'"
    :aria-label="currentTheme === 'pearl' ? '切换到石墨黑' : '切换到雾白'"
    @click="applyTheme(currentTheme === 'pearl' ? 'graphite' : 'pearl')"
  >
    <Moon v-if="currentTheme === 'pearl'" :size="20" />
    <Sun v-else :size="21" />
  </button>
  <div v-else class="appearance" role="group" aria-label="界面外观">
    <button
      v-for="option in options" :key="option.id" type="button"
      :aria-pressed="currentTheme === option.id" @click="applyTheme(option.id)"
    >
      <component :is="option.icon" :size="17" />{{ option.label }}
    </button>
  </div>
</template>

<style scoped>
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 44px;
  padding: 0;
  border: none;
  background: none;
  color: var(--text-soft);
  cursor: pointer;
}
.theme-toggle { width: 44px; border-radius: 50%; }
.theme-toggle:hover { background: var(--surface-soft); color: var(--text); }
.appearance {
  margin-top: 22px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  padding: 3px;
  border-radius: 14px;
  background: var(--surface-soft);
}
.appearance button { border-radius: 11px; font-size: 14px; font-weight: 500; }
.appearance button[aria-pressed=true] {
  color: var(--text);
  background: var(--selected-control);
  box-shadow: var(--shadow-contact);
}
</style>
