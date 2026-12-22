<template>
  <div class="toast-stack">
    <TransitionGroup name="toast">
      <ToastCard
        v-for="item in notifications"
        :key="item.id"
        :message="item.message"
        :tone="item.type === 'error' || item.type === 'warning' ? 'error' : 'success'"
        @close="$emit('remove', item.id)"
      />
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import ToastCard from '@/components/ui/ToastCard.vue'

interface Notification {
  id: number
  type: 'success' | 'error' | 'warning' | 'info'
  message: string
  duration?: number
}

defineProps<{ notifications: Notification[] }>()
defineEmits<{ remove: [id: number] }>()
</script>
