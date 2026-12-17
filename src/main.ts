import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import router from './router'
import { isNative } from './lib/native'
import './styles/base.css'
import './lib/theme'

createApp(App).use(createPinia()).use(router).mount('#app')

// Service worker: offline app shell + Web Push. The Android app bundles its files and has its own native service.
if (!isNative) registerSW({ immediate: true })
