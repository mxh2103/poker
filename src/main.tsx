import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ProjectorApp } from './screens/ProjectorScreen.tsx'

// The projector window is a separate, read-only view that only listens to the Duo channel.
const isProjector = window.location.hash.startsWith('#/beamer')

createRoot(document.getElementById('root')!).render(<StrictMode>{isProjector ? <ProjectorApp /> : <App />}</StrictMode>)
