import { useEffect, useState } from 'react'
import Participant from './screens/Participant.jsx'
import Staff from './screens/Staff.jsx'
import Admin from './screens/Admin.jsx'
import { setOffline, useOffline } from './lib/offline.js'
import { REMOTE, serverStatus } from './lib/mockServer.js'
import { useDb } from './lib/useDb.js'

// 시연용 화면 전환. 실제 앱에서는 로그인한 계정 종류에 따라 화면이 정해진다.
// 주소 끝(#participant, #staff, #admin)으로 탭마다 다른 화면을 열 수 있다.
const ROLES = [
  { id: 'participant', label: '참여자 앱' },
  { id: 'staff', label: '담당자 스캔' },
  { id: 'admin', label: '관리자 (PC)' },
]

export default function App() {
  const [role, setRole] = useState(() => location.hash.slice(1) || 'participant')
  useEffect(() => {
    const on = () => setRole(location.hash.slice(1) || 'participant')
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = (id) => { location.hash = id }
  const net = useOffline()
  useDb()

  return (
    <div className="shell">
      <header className="demo-bar">
        <span className="demo-tag">베타 초안 · 모의 데이터</span>
        {REMOTE && <span className={`srv-tag ${serverStatus}`}>{{ ok: '서버 연결됨', down: '서버 연결 안 됨', connecting: '서버 연결 중' }[serverStatus]}</span>}
        <nav>
          {ROLES.map((r) => (
            <button key={r.id} className={role === r.id ? 'on' : ''} onClick={() => go(r.id)}>{r.label}</button>
          ))}
        </nav>
        {/* 오프라인 임시 저장(F2-7) 시연: 누르면 통신이 끊긴 것처럼 동작하고, 다시 누르면 저장한 것을 보낸다 */}
        <button className={`net-toggle ${net.offline ? 'on' : ''}`} onClick={() => setOffline(!net.offline)}>
          {net.offline ? `통신 끊김 시연 중 (대기 ${net.count}건) · 다시 연결` : '통신 끊김 시연'}
        </button>
      </header>
      {role === 'admin'
        ? <Admin />
        : <div className="phone">{role === 'staff' ? <Staff /> : <Participant />}</div>}
      <footer className="demo-note">
        {REMOTE ? '서버 모드: 같은 서버에 접속한 휴대폰과 PC가 같은 데이터를 봅니다.' : '같은 브라우저의 탭끼리만 데이터가 이어집니다 (예: 탭 하나는 #participant, 다른 탭은 #admin). 휴대폰과 PC를 함께 쓰려면 서버 모드로 실행하세요 (README).'}
      </footer>
    </div>
  )
}
