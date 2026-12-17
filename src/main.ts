import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import router from './router'
import './styles/base.css'

createApp(App).use(createPinia()).use(router).mount('#app')

// Service worker: offline app shell + receives push notifications
registerSW({ immediate: true })
