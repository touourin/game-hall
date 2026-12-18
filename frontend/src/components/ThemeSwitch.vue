<script setup lang="ts">
import { computed } from 'vue'
import { Check, MoonStar, Gamepad2 } from '@lucide/vue'
import { applyTheme, currentTheme, themeNames, themes } from '../theme'

defineProps<{ compact?: boolean }>()
const icons = { graphite: MoonStar, pearl: Gamepad2 }
const options = themeNames.map(id => ({ id, icon: icons[id] }))
const target = computed(() => options[(themeNames.indexOf(currentTheme.value) + 1) % options.length])
const action = computed(() => `切换到${themes[target.value.id].label}`)
</script>

<template>
  <button
    v-if="compact" class="theme-toggle" type="button"
    :title="action" :aria-label="action"
    @click="applyTheme(target.id)"
  >
    <component :is="target.icon" :size="21" />
  </button>
  <div v-else class="appearance" role="group" aria-label="选择主题">
    <button
      v-for="option in options" :key="option.id" type="button"
      :aria-pressed="currentTheme === option.id" @click="applyTheme(option.id)"
    >
      <img :src="themes[option.id].cover" alt="" />
      <span><component :is="option.icon" :size="16" />{{ themes[option.id].label }}</span>
      <Check v-if="currentTheme === option.id" class="chosen" :size="20" :stroke-width="3" />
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
.appearance { margin-top: 22px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.appearance button {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--surface-inset);
  font-size: 14px;
  font-weight: 600;
}
.appearance img { width: 100%; aspect-ratio: 2 / 1; object-fit: cover; object-position: 76% center; }
.appearance span { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; }
.appearance button[aria-pressed=true] {
  color: var(--accent);
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.chosen {
  position: absolute;
  right: 6px;
  top: 6px;
  padding: 3px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-contrast);
}
</style>
