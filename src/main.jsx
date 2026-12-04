import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/neutral-theme.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { SiteContentProvider } from './context/SiteContentContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
        <SiteContentProvider>
          <App />
        </SiteContentProvider>
    </AuthProvider>
  </StrictMode>,
)
