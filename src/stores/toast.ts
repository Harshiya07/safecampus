import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  text: string
  tone: 'ok' | 'err' | 'info'
}

export const useToast = defineStore('toast', () => {
  const items = ref<Toast[]>([])
  let n = 0
  function show(text: string, tone: Toast['tone'] = 'info') {
    const id = ++n
    items.value.push({ id, text, tone })
    setTimeout(() => (items.value = items.value.filter((t) => t.id !== id)), 3800)
  }
  return { items, show, ok: (t: string) => show(t, 'ok'), err: (t: string) => show(t, 'err') }
})
