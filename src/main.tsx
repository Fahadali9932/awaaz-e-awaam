import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './features/department/v20-atmospheric.css'
import App from './App'
import './styles/press-feedback.css'
import {installPressFeedback} from './services/pressFeedback'

const disposePressFeedback=installPressFeedback()
if(import.meta.hot)import.meta.hot.dispose(disposePressFeedback)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/* The root worker intercepts citizen navigations only; the department worker retains its own scope. */
if (import.meta.env.PROD && 'serviceWorker' in navigator && !/^\/(department|admin)(\/|$)/i.test(window.location.pathname)) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/citizen-offline-sw.js', { scope: '/' }).catch(() => {
      // The in-app offline screen still works if service workers are unavailable.
    });
  }, { once: true });
}
