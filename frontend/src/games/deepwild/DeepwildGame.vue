<script setup lang="ts">
import { ref, watch } from 'vue'
import { Compass } from '@lucide/vue'
import UiButton from '../../components/ui/UiButton.vue'
import type { ArcadeSnapshot } from '../../types/arcade'
import DeepwildFrame from './DeepwildFrame.vue'

const props = defineProps<{ snapshot: ArcadeSnapshot }>()
const expanded = ref(true)
watch(() => props.snapshot.gameId, () => { expanded.value = true })
</script>

<template>
  <section v-if="snapshot.phase === 'playing'" class="surface expedition">
    <div>
      <strong>双人探险 · {{ snapshot.roomCode }}</strong>
      <p>返回房间后时间继续。退出探险会保存已着陆的据点，下次从「双人存档」继续。</p>
    </div>
    <UiButton variant="primary" @click="expanded = true">
      <Compass :size="20" /> 进入探险
    </UiButton>
    <DeepwildFrame
      v-if="expanded" :key="snapshot.gameId" :snapshot="snapshot" @close="expanded = false"
    />
  </section>
</template>

<style scoped>
.expedition { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; padding: 24px; }
.expedition p { margin: 6px 0 0; color: var(--text-soft); }
</style>
