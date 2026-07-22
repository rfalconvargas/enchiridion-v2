import React from 'react'
import ReactDOM from 'react-dom/client'
import EnchiridionApp from './App' // Points straight to your version control dashboard
import SalientApp from './salient/SalientApp'
import './index.css' // Loads our clean Tailwind directives
import './salient/salient.css'

const isSalientRoute =
  window.location.pathname === '/salient' ||
  window.location.pathname === '/salient/'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isSalientRoute ? <SalientApp /> : <EnchiridionApp />}
  </React.StrictMode>,
)
