import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './design/cristal.css'
import './votacion.css'
import { applyStoredTheme } from './design/theme'
import { App } from './App'

applyStoredTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
