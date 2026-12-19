<script setup lang="ts">
import DeepwildFrame from './DeepwildFrame.vue'

defineProps<{ accountId: string }>()
defineEmits<{ close: [] }>()
</script>

<template>
  <DeepwildFrame :account-id="accountId" @close="$emit('close')" />
</template>
