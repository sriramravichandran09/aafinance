import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App.jsx'

// Service worker only runs in the browser PWA — not inside the native Capacitor shell
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
  })
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) return (
      <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'100vh', background:'#07080f', padding:32, fontFamily:"'Inter',system-ui,sans-serif" }}>
        <div style={{ fontSize:40, marginBottom:16 }}>⚠️</div>
        <div style={{ fontSize:18, fontWeight:700, color:'#fff', marginBottom:8, textAlign:'center' }}>Something went wrong</div>
        <div style={{ fontSize:13, color:'#888', marginBottom:32, textAlign:'center', maxWidth:280, lineHeight:1.6 }}>
          {String(this.state.err).replace(/^Error:\s*/,'')}
        </div>
        <button
          onClick={() => { this.setState({ err: null }); window.location.hash = ''; }}
          style={{ padding:'13px 28px', background:'#00c878', border:'none', borderRadius:14, color:'#000', fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}
        >
          Go back
        </button>
      </div>
    );
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
