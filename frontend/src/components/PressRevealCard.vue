<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, EyeOff, Lock } from '@lucide/vue'
import type { RevealArtworkFraming } from './uiTypes'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    hint?: string
    artwork?: string | null
    artworkLabel?: string
    artworkFraming?: RevealArtworkFraming
  }>(),
  {
    subtitle: '',
    hint: '按住查看，松开隐藏',
    artwork: null,
    artworkLabel: '',
    artworkFraming: () => ({
      scale: 1,
      originXPercent: 50,
      originYPercent: 50,
    }),
  },
)

const emit = defineEmits<{ seen: [] }>()
const pressed = ref(false)
const hasSeen = ref(false)
const artworkStyle = computed(() => ({
  backgroundImage: props.artwork ? `url(${JSON.stringify(props.artwork)})` : undefined,
}))

function reveal() {
  pressed.value = true
  if (!hasSeen.value) {
    hasSeen.value = true
    emit('seen')
  }
}

function hide() {
  pressed.value = false
}
</script>

<template>
  <div class="press-reveal-shell" :class="{ illustrated: Boolean(artwork) }">
    <div v-if="artwork && artworkLabel" class="press-reveal-art-label">
      <Lock :size="13" />
      <span>本局画风</span>
      <strong>{{ artworkLabel }}</strong>
    </div>

    <button
      type="button"
      class="press-reveal-card"
      :class="{ illustrated: Boolean(artwork) }"
      @pointerdown.prevent="reveal"
      @pointerup.prevent="hide"
      @pointercancel="hide"
      @pointerleave="hide"
      @keydown.space.prevent="reveal"
      @keyup.space.prevent="hide"
      @keydown.enter.prevent="reveal"
      @keyup.enter.prevent="hide"
      @contextmenu.prevent
      @dragstart.prevent
      @selectstart.prevent
    >
      <template v-if="pressed">
        <span
          v-if="artwork"
          class="press-reveal-art"
          :style="artworkStyle"
          aria-hidden="true"
        >
          <slot name="artwork-overlay" />
        </span>
        <div class="press-reveal-content" :class="{ illustrated: Boolean(artwork) }">
          <Eye v-if="!artwork" :size="22" />
          <div class="press-reveal-heading">
            <strong>{{ title }}</strong>
            <span v-if="subtitle">{{ subtitle }}</span>
          </div>
          <slot />
        </div>
      </template>
      <div v-else class="press-reveal-cover">
        <EyeOff :size="25" />
        <strong>私密信息</strong>
        <span>{{ hint }}</span>
      </div>
    </button>
  </div>
</template>

<style scoped>
.press-reveal-shell { display: grid; gap: 10px; -webkit-touch-callout: none; }
.press-reveal-shell.illustrated { width: min(100%, 400px); margin-inline: auto; }
.press-reveal-art-label { display: inline-flex; align-items: center; justify-self: end; gap: 6px; border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--line)); border-radius: 999px; padding: 6px 9px; color: var(--muted); background: color-mix(in srgb, var(--accent) 7%, var(--surface-inset)); font-size: 9px; font-weight: 850; }
.press-reveal-art-label svg, .press-reveal-art-label strong { color: var(--accent); }
.press-reveal-card { position: relative; display: grid; width: 100%; min-height: 300px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--accent) 36%, var(--line)); border-radius: 26px; padding: 24px; color: var(--text); background: radial-gradient(circle at 50% 15%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 34%), var(--surface-elevated); box-shadow: var(--shadow-card); cursor: pointer; touch-action: none; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
.press-reveal-card.illustrated { aspect-ratio: 2 / 3; min-height: 0; border: 0; padding: 0; color: #f5f3e9; background: #071412; box-shadow: none; isolation: isolate; }
.press-reveal-card::before, .press-reveal-card::after { position: absolute; width: 110px; height: 110px; border: 1px solid color-mix(in srgb, var(--accent) 18%, transparent); border-radius: 50%; content: ''; }
.press-reveal-card::before { top: -54px; left: -54px; }
.press-reveal-card::after { right: -54px; bottom: -54px; }
.press-reveal-card.illustrated::before, .press-reveal-card.illustrated::after { display: none; }
.press-reveal-cover, .press-reveal-content { position: relative; z-index: 2; display: grid; place-items: center; align-content: center; gap: 10px; text-align: center; }
.press-reveal-cover svg, .press-reveal-content > svg { color: var(--accent); }
.press-reveal-cover strong { font-family: "Songti SC", serif; font-size: 24px; }
.press-reveal-cover span { color: var(--muted); font-size: 11px; }
.press-reveal-heading { display: contents; }
.press-reveal-heading strong { font-family: "Songti SC", serif; font-size: 34px; }
.press-reveal-heading span { color: var(--text-soft); font-size: 12px; font-weight: 700; }
.press-reveal-art { position: absolute; z-index: 0; inset: 0; width: 100%; height: 100%; background-position: center; background-repeat: no-repeat; background-size: contain; pointer-events: none; }
.press-reveal-content.illustrated {
  align-self: end;
  gap: 6px;
  margin: 12px;
  padding: 12px;
  border: 1px solid rgba(255, 255, 255, .28);
  border-radius: 16px;
  color: #fff;
  background: rgba(15, 18, 36, .7);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  overflow-wrap: anywhere;
}
.illustrated .press-reveal-heading { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px; }
.illustrated .press-reveal-heading strong { font-size: 23px; }
.illustrated .press-reveal-heading span { color: #fff0cc; }
.press-reveal-content.illustrated :deep(.secret-description) { margin: 0; color: #fff; font-size: 13px; line-height: 1.5; }
.press-reveal-content.illustrated :deep(.knowledge-list span) { padding: 4px 7px; border-color: rgba(255, 255, 255, .24); color: #fff; background: rgba(255, 255, 255, .09); font-size: 11px; }
.press-reveal-content.illustrated :deep(.muted-secret) { color: #e0e3ef; }
</style>
