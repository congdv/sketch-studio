import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadStudio } from './store/studio.ts'

const root = createRoot(document.getElementById('root')!)

// Projects live in studio-data/ on disk; load them before the first render.
loadStudio().then((studio) => root.render(
  <StrictMode>
    <App studio={studio} />
  </StrictMode>,
)).catch((error: Error) => root.render(
  <p className="loadError">Could not load studio-data: {error.message}. Start Studio with npm run dev.</p>,
))
