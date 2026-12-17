import { onBeforeUnmount, ref } from 'vue'

/** A ticking timestamp for live "x seconds ago" / stopwatch labels. */
export function useNow(ms = 1000) {
  const now = ref(Date.now())
  const t = window.setInterval(() => (now.value = Date.now()), ms)
  onBeforeUnmount(() => clearInterval(t))
  return now
}
