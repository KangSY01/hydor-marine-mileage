import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)

// PWA: 한 번 연 화면을 저장해 다음 실행을 빠르게 (3초 목표). 지원하지 않는 환경이면 조용히 넘어감.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
