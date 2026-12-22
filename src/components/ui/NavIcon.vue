<template>
  <!-- 选中时用实心图形，未选中用线条 -->
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    :fill="active ? 'currentColor' : 'none'"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'home'">
      <path d="M4 10.6 12 4l8 6.6V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" />
      <path :class="{ knockout: active }" d="M9.5 20.5V15h5v5.5" fill="none" />
    </template>
    <template v-else-if="name === 'items'">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path :class="{ knockout: active }" d="m8.2 12.2 2.6 2.6 5-5.2" fill="none" />
    </template>
    <template v-else-if="name === 'calendar'">
      <rect x="4" y="5.5" width="16" height="15" rx="3.5" />
      <path d="M8.5 3v4M15.5 3v4" />
      <path :class="{ knockout: active }" d="M7.5 11h9" />
    </template>
    <template v-else>
      <path d="M4 8h16M4 16h16" />
      <circle cx="15" cy="8" r="2.6" :fill="active ? 'currentColor' : 'white'" />
      <circle cx="9" cy="16" r="2.6" :fill="active ? 'currentColor' : 'white'" />
    </template>
  </svg>
</template>

<script setup lang="ts">
export type NavIconName = 'home' | 'items' | 'calendar' | 'settings'

defineProps<{ name: NavIconName; active: boolean }>()
</script>

<style scoped>
.knockout {
  stroke: white;
}
</style>
