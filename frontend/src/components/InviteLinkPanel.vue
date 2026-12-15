<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Check, Copy, Link2, Share2 } from '@lucide/vue'
import { copyText } from '../clipboard'

const props = withDefaults(
  defineProps<{
    url: string
    shareTitle?: string
    shareText?: string
  }>(),
  {
    shareTitle: '游戏邀请',
    shareText: '点击链接加入游戏房间',
  },
)

const copyStatus = ref<'idle' | 'copied' | 'failed'>('idle')
const canShare = computed(() => typeof navigator.share === 'function')

let resetTimer: number | undefined
onBeforeUnmount(() => window.clearTimeout(resetTimer))

function selectLink(event: Event) {
  const input = event.currentTarget
  if (input instanceof HTMLInputElement) input.select()
}

async function copyInviteLink() {
  copyStatus.value = (await copyText(props.url)) ? 'copied' : 'failed'
  window.clearTimeout(resetTimer)
  if (copyStatus.value === 'failed') return
  resetTimer = window.setTimeout(() => {
    copyStatus.value = 'idle'
  }, 1800)
}

async function shareInviteLink() {
  try {
    await navigator.share({
      title: props.shareTitle,
      text: props.shareText,
      url: props.url,
    })
  } catch {
    // Closing the system share sheet does not require an error message.
  }
}
</script>

<template>
  <div class="invite-link-panel">
    <label v-if="copyStatus === 'failed'" class="invite-link-field">
      <Link2 :size="16" />
      <input
        :value="url"
        readonly
        aria-label="邀请链接"
        @click="selectLink"
        @focus="selectLink"
      />
    </label>
    <div class="invite-link-actions">
      <button type="button" data-ui-interaction="lift" @click="copyInviteLink">
        <Check v-if="copyStatus === 'copied'" :size="17" />
        <Copy v-else :size="17" />
        {{ copyStatus === 'copied' ? '已复制' : copyStatus === 'failed' ? '复制失败' : '复制邀请链接' }}
      </button>
      <slot />
      <button v-if="canShare" class="invite-share" type="button" aria-label="分享" data-ui-interaction="lift" @click="shareInviteLink">
        <Share2 :size="17" />
        <span>分享</span>
      </button>
    </div>
    <p role="alert" v-if="copyStatus === 'failed'">自动复制失败，请长按或点击上方链接手动复制。</p>
  </div>
</template>

<style scoped>
.invite-link-panel {
  display: grid;
  gap: 9px;
  width: fit-content;
  max-width: 100%;
}

.invite-link-field {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 9px 11px;
  color: white;
  background: #111b2c;
}

.invite-link-field svg {
  flex: 0 0 auto;
  color: var(--accent);
}

.invite-link-field input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  padding: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 16px;
}

.invite-link-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.invite-link-actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  border: 1px solid #ffffff40;
  border-radius: 24px;
  padding: 0 16px;
  color: white;
  background: #101b2d59;
  backdrop-filter: blur(14px);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.invite-link-actions button:first-child { background: #fff; color: #141922; }
.invite-link-panel p { margin: 0; color: white; font-size: 13px; }
@container (max-width: 510px) {
  .invite-link-actions { gap: 6px; }
  .invite-link-actions button { padding-inline: 12px; font-size: 13px; }
}
@container (max-width: 400px) {
  .invite-link-actions .invite-share { padding-inline: 11px; }
  .invite-share span { display: none; }
}
</style>
