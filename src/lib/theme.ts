/** Light "retro pastel" or dark neumorphic theme, remembered per device. */
import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark'
const KEY = 'sc_theme'
const BAR = { light: '#efe8da', dark: '#262833' } as const

function initial(): Theme {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return 'light'
}

export const theme = ref<Theme>(initial())

function apply(t: Theme) {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t])
}
apply(theme.value)
watch(theme, (t) => {
  localStorage.setItem(KEY, t)
  apply(t)
})

export function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
}
