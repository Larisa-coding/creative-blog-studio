import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import { registerSW } from 'virtual:pwa-register'
import { App } from '@/App'
import { useJobStore } from '@/stores/jobStore'
import '@/styles/global.css'
import '@fontsource/unbounded/cyrillic-500.css'
import '@fontsource/unbounded/latin-500.css'
import '@fontsource/unbounded/cyrillic-700.css'
import '@fontsource/unbounded/latin-700.css'
import '@fontsource/manrope/cyrillic-400.css'
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/literata/cyrillic-400.css'
import '@fontsource/literata/latin-400.css'
import '@fontsource/literata/cyrillic-400-italic.css'
import '@fontsource/literata/latin-400-italic.css'
import '@fontsource/jetbrains-mono/cyrillic-400.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import 'sonner/dist/styles.css'

const updateSW = registerSW({
  onNeedRefresh() {
    useJobStore.getState().setUpdate(() => {
      void updateSW(true)
    })
  },
})

const root = document.getElementById('root')
if (!root) throw new Error('Нет корневого узла')

createRoot(root).render(
  <StrictMode>
    <App />
    <Toaster theme="dark" position="bottom-right" />
  </StrictMode>,
)
