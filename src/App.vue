<script setup lang="ts">
import { computed } from 'vue'
import { useStudent } from '@/stores/student'
import Toaster from '@/components/Toaster.vue'

const student = useStudent()
// The light under the glass turns red while a critical alert is live
const alarm = computed(() => student.current?.severity === 'critical')
</script>

<template>
  <div class="backdrop" :class="{ alarm }" aria-hidden="true"><i /><i /><i /></div>
  <RouterView />
  <Toaster />
</template>
