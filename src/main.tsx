import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ProjectorApp } from './screens/ProjectorScreen.tsx'

// The projector window is a separate, read-only view that only listens to the Duo channel.
const isProjector = window.location.hash.startsWith('#/beamer')

createRoot(document.getElementById('root')!).render(<StrictMode>{isProjector ? <ProjectorApp /> : <App />}</StrictMode>)

// Offline support (production build only): the service worker caches the app files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
