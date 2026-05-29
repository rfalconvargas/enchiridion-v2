import React from 'react'
import ReactDOM from 'react-dom/client'
import EnchiridionApp from './App' // Points straight to your version control dashboard
import './index.css' // Loads our clean Tailwind directives

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <EnchiridionApp />
  </React.StrictMode>,
)