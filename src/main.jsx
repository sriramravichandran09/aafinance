import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
// Self-host Inter so the UI renders correctly offline and inside the native shell (no
// flash-of-fallback-font waiting on the Google Fonts CDN). Weights match the design system.
// Latin subset only — the app is English/INR, so the cyrillic/greek/vietnamese subsets
// (which add ~36 extra @font-face rules + font files) only slowed first layout at launch.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/inter/latin-900.css'
import App from './App.jsx'

// Service worker only runs in the browser PWA — not inside the native Capacitor shell
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
  })
}

// Warm the lazy ZyncBot chunk in the background once the app is idle, so the first time the
// user opens the bot it's already imported + parsed (no first-open stall). Best-effort.
const _warmChat = () => { import('./chat/ChatTab.jsx').catch(() => {}); };
if (typeof requestIdleCallback === 'function') requestIdleCallback(_warmChat, { timeout: 4000 });
else setTimeout(_warmChat, 2500);

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null, info: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) {
    // Persist the most recent crash so we can show details after reload (dev convenience).
    try { localStorage.setItem('zfLastCrash', JSON.stringify({ msg: String(err), stack: err?.stack, ts: Date.now() })); } catch {}
    console.error('App crashed:', err, info);
    this.setState({ info });
  }
  render() {
    if (this.state.err) return (
      <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'100vh', background:'#07080f', padding:32, fontFamily:"'Inter',system-ui,sans-serif" }}>
        <div style={{ fontSize:40, marginBottom:16 }}>⚠️</div>
        <div style={{ fontSize:18, fontWeight:700, color:'#fff', marginBottom:8, textAlign:'center' }}>Something went wrong</div>
        <div style={{ fontSize:13, color:'#888', marginBottom:24, textAlign:'center', maxWidth:320, lineHeight:1.6 }}>
          {String(this.state.err).replace(/^Error:\s*/,'') || 'An unexpected error occurred.'}
        </div>
        <div style={{ display:'flex', gap:10 }}>
          <button
            onClick={() => { this.setState({ err: null, info: null }); }}
            style={{ padding:'13px 22px', background:'transparent', border:'1px solid #2a2e35', borderRadius:14, color:'#fff', fontSize:14, fontWeight:600, cursor:'pointer', fontFamily:'inherit' }}
          >
            Try again
          </button>
          <button
            onClick={() => { window.location.reload(); }}
            style={{ padding:'13px 22px', background:'#00c878', border:'none', borderRadius:14, color:'#000', fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}
          >
            Reload app
          </button>
        </div>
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
