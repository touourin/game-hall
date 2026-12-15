<script setup lang="ts">
import { inject } from 'vue'
import { UsersRound } from '@lucide/vue'
import { panelKey } from './friends'

const panel = inject(panelKey, null)
defineProps<{ compact?: boolean }>()
</script>

<template>
  <button v-if="panel" class="friend-entry" type="button" aria-label="打开好友" aria-haspopup="dialog"
    :title="panel.badge ? '好友 · ' + panel.badge + ' 条未读' : '好友'" @click="panel.visible = true">
    <UsersRound :size="20" />
    <span v-if="!compact">好友</span>
    <b v-if="panel.badge" aria-live="polite">{{ panel.badge > 99 ? '99+' : panel.badge }}</b>
  </button>
</template>

<style scoped>
.friend-entry { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 40px; min-height: 42px; border: 0; padding: 0 6px; background: transparent; color: var(--text-soft); font: inherit; cursor: pointer; }
.friend-entry b { position: absolute; top: 1px; right: -2px; min-width: 17px; padding: 0 4px; border-radius: 15px; background: #ce354d; color: white; font-size: 10px; font-weight: 700; line-height: 17px; }
</style>
