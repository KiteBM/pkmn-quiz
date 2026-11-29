import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import App from './App.vue'
import { useAuthStore } from './stores/auth'

const app = createApp(App)
app.use(createPinia())
app.mount('#app')

// Restore a previous session (if any) in the background; the app is usable as guest meanwhile.
void useAuthStore().init()
