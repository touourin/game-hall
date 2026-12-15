<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, DoorOpen, Flag } from '@lucide/vue'
import type { ArcadeMembershipTarget } from '../types/arcade'
import type { RoomExitPolicy } from '../game-platform/presentation/roomExit'
import ConfirmModal from './ui/ConfirmModal.vue'
import UiButton from './ui/UiButton.vue'
import UiIconButton from './ui/UiIconButton.vue'

const props = withDefaults(
  defineProps<{
    target?: ArcadeMembershipTarget | null
    policy?: RoomExitPolicy | null
    busy?: boolean
    appearance?: 'icon' | 'button'
    allowDetach?: boolean
  }>(),
  {
    busy: false,
    appearance: 'icon',
    allowDetach: true,
  },
)

const emit = defineEmits<{
  leave: [target: ArcadeMembershipTarget]
  detach: []
  abandon: [target: ArcadeMembershipTarget]
}>()

const confirmation = ref<{
  target: ArcadeMembershipTarget
  policy: NonNullable<RoomExitPolicy['confirmation']>
} | null>(null)
const disabled = computed(() => props.busy || !props.target || !props.policy)
const triggerLabel = computed(() => props.policy?.triggerLabel ?? '退出房间')

watch(() => props.target?.game_id, () => { confirmation.value = null })

function requestExit() {
  if (disabled.value || !props.target || !props.policy) return
  const target = { ...props.target }
  if (!props.policy.confirmation) {
    emit('leave', target)
    return
  }
  // Freeze both the consent text and its seat/round while the dialog is open.
  confirmation.value = { target, policy: { ...props.policy.confirmation } }
}

function confirm(action: 'detach' | 'abandon') {
  const saved = confirmation.value
  if (!saved || disabled.value) return
  confirmation.value = null
  if (action === 'detach') emit('detach')
  else emit('abandon', saved.target)
}
</script>

<template>
  <UiIconButton v-if="appearance === 'icon'" class="exit-room-trigger" :aria-label="triggerLabel" :disabled="disabled" @click="requestExit">
    <DoorOpen :size="20" />
  </UiIconButton>
  <UiButton v-else class="exit-room-trigger" :disabled="disabled" @click="requestExit">
    <DoorOpen :size="18" /> {{ triggerLabel }}
  </UiButton>

  <ConfirmModal
    v-if="confirmation"
    :title="confirmation.policy.title"
    :description="confirmation.policy.description"
    close-label="取消退出"
    panel-class="exit-room-modal"
    @close="confirmation = null"
  >
    <template #icon><DoorOpen :size="25" /></template>
    <template #actions>
      <div class="exit-room-actions">
        <UiButton
          v-if="!allowDetach || !confirmation.policy.canDetach"
          @click="confirmation = null"
        >
          取消退出
        </UiButton>
        <UiButton
          v-else
          :disabled="disabled"
          @click="confirm('detach')"
        >
          <ArrowLeft :size="17" /> 暂时返回
        </UiButton>
        <UiButton
          variant="danger"
          class="confirm"
          :disabled="disabled"
          @click="confirm('abandon')"
        >
          <Flag :size="17" />
          {{ confirmation.policy.confirmLabel }}
        </UiButton>
      </div>
    </template>
  </ConfirmModal>
</template>
