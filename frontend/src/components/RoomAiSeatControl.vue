<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Bot, Plus } from '@lucide/vue'
import type { ArcadeAiConfig } from '../types/arcade'

const props = withDefaults(defineProps<{
  config?: ArcadeAiConfig | null
  availableSeats: number
  busy?: boolean
}>(), {
  config: null,
  busy: false,
})

const emit = defineEmits<{
  add: [difficulty: string]
}>()

const difficulties = computed(() => props.config?.difficulties ?? [])
const defaultDifficulty = computed(() => (
  props.config?.defaultDifficulty
  ?? difficulties.value[0]?.key
  ?? 'normal'
))
const selectedDifficulty = ref(defaultDifficulty.value)

watch(defaultDifficulty, (difficulty) => {
  selectedDifficulty.value = difficulty
})

function addAiPlayer() {
  emit('add', selectedDifficulty.value)
}
</script>

<template>
  <article class="room-ai-seat-control" aria-label="AI 空席位">
    <span class="room-ai-seat-icon" aria-hidden="true">
      <Bot :size="20" />
    </span>
    <div class="room-ai-seat-copy">
      <strong>添加 AI 玩家</strong>
      <small>填补空席 · 还可加入 {{ availableSeats }} 名</small>
    </div>
    <div class="room-ai-seat-actions">
      <label v-if="difficulties.length > 1" class="room-ai-difficulty">
        <select v-model="selectedDifficulty" aria-label="AI 难度">
          <option
            v-for="difficulty in difficulties"
            :key="difficulty.key"
            :value="difficulty.key"
          >{{ difficulty.label }}</option>
        </select>
      </label>
      <button
        type="button"
        class="room-ai-add-button"
        data-ui-interaction="lift"
        aria-label="添加 AI 玩家"
        :disabled="busy"
        @click="addAiPlayer"
      >
        <Plus :size="16" />
        <span>添加</span>
      </button>
    </div>
  </article>
</template>

<style scoped>
.room-ai-seat-control {
  container: ai-seat / inline-size;
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  flex: 0 0 var(--player-card-width);
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 68px;
  padding: 10px;
  border: 1px dashed color-mix(in srgb, var(--accent) 48%, var(--line));
  border-radius: var(--radius-card);
  background: var(--surface-glass);
  box-shadow: var(--shadow-contact), inset 0 1px 0 var(--metal-edge);
}

.room-ai-seat-icon {
  width: 34px;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb,var(--accent) 28%,var(--line));
  border-radius: var(--radius-control);
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 13%, transparent);
}

.room-ai-seat-copy {
  min-width: 0;
}

.room-ai-seat-copy strong,
.room-ai-seat-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-ai-seat-copy small {
  margin-top: 2px;
  color: var(--muted);
  font-size: 10px;
}

.room-ai-seat-actions {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.room-ai-difficulty {
  display: flex;
}

.room-ai-difficulty select {
  min-width: 76px;
  min-height: 34px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 0 25px 0 9px;
  color: var(--text);
  background: var(--surface-raised);
  font: inherit;
  font-size: 11px;
}

.room-ai-add-button {
  min-height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid color-mix(in srgb, var(--accent) 58%, var(--line));
  border-radius: var(--radius-control);
  padding: 0 10px;
  color: var(--primary-text);
  background: linear-gradient(145deg, var(--primary-start), var(--primary-end));
  box-shadow:
    0 8px 18px color-mix(in srgb, var(--accent) 18%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, .28);
  font-weight: 900;
}

.room-ai-add-button:disabled {
  cursor: wait;
  opacity: .55;
}


@container ai-seat (max-width: 470px) {
  .room-ai-seat-actions {
    grid-column: 1 / -1;
  }

  .room-ai-difficulty {
    flex: 1 1 auto;
  }

  .room-ai-difficulty select {
    width: 100%;
  }

  .room-ai-add-button {
    flex: 0 0 auto;
  }
}

@media (max-width: 860px) {
  .room-ai-seat-control {
    flex-basis: calc(33.333333% - 6.667px);
  }
}

@media (max-width: 620px), (orientation: landscape) and (max-height: 600px) and (max-width: 980px) {
  .room-ai-seat-control {
    flex-basis: calc(50% - 5px);
  }
}

@media (max-width: 430px) {
  .room-ai-seat-control {
    flex-basis: 100%;
  }
}

.room-ai-seat-control.lobby-ai {
  grid-template-columns: auto minmax(0, 1fr) auto;
  min-height: 0;
  padding: 14px 0 0;
  background: transparent;
  box-shadow: none;
  border: 0;
  border-radius: 0;
  border-top: 1px solid var(--line);
}
.lobby-ai .room-ai-seat-icon { background: none; border: none; }
.lobby-ai .room-ai-seat-actions { grid-column: auto; }
.lobby-ai .room-ai-add-button {
  min-height: 40px;
  border: none;
  padding: 0 16px;
  border-radius: 24px;
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  box-shadow: none;
}
.lobby-ai .room-ai-seat-copy strong { font-size: 14px; }
.lobby-ai .room-ai-seat-copy small { font-size: 11px; }
.lobby-ai .room-ai-difficulty select { font-size: 16px; }
@container ai-seat (max-width: 380px) {
  .lobby-ai .room-ai-seat-copy small { display: none; }
  .lobby-ai .room-ai-seat-actions { gap: 4px; }
  .lobby-ai .room-ai-add-button { padding-inline: 12px; }
  .lobby-ai .room-ai-difficulty select { padding-inline: 6px; }
}
@container ai-seat (max-width: 320px) {
  .lobby-ai .room-ai-seat-icon { display: none; }
  .lobby-ai .room-ai-seat-copy { grid-column: 1 / 3; }
  .lobby-ai .room-ai-seat-copy strong { font-size: 13px; }
}
</style>
