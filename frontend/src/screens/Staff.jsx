import { useRef, useState } from 'react'
import jsQR from 'jsqr'
import Camera from '../components/Camera.jsx'
import { db, getActivity, proxyCheckIn, proxyRegister, verifyScan } from '../lib/mockServer.js'
import { useDb } from '../lib/useDb.js'
import { enqueue, isOffline, useOffline } from '../lib/offline.js'

// 담당자 스캔 화면 (확정: 담당자가 참여자의 개인 QR을 스캔)
const STATUS_STYLE = {
  credited: { cls: 'ok', title: '적립 완료' },
  start: { cls: 'ok', title: '시작 인증' },
  duplicate: { cls: 'warn', title: '이미 인증됨' },
  limit: { cls: 'warn', title: '오늘 횟수 초과' },
  cap: { cls: 'warn', title: '연간 한도' },
  expired: { cls: 'bad', title: '만료된 QR' },
  outside: { cls: 'bad', title: '운영시간 아님' },
  invalid: { cls: 'bad', title: '인증 불가' },
  daylimit: { cls: 'warn', title: '하루 참여 제한' },
  excluded: { cls: 'ok', title: '출석 기록 (적립 제외)' },
  queued: { cls: 'warn', title: '저장됨 · 전송 대기' },
}
const USER_TYPES = ['지역주민', '학생', '어업인', '해양레저 이용자']

export default function Staff() {
  useDb()
  const net = useOffline()
  const [tab, setTab] = useState('scan')
  const activities = db().activities.filter((a) => a.mode !== 'photo')
  const [activityId, setActivityId] = useState('')
  const [result, setResult] = useState(null)
  const [manual, setManual] = useState('')
  const [scanning, setScanning] = useState(true)
  const canvasRef = useRef(document.createElement('canvas'))
  const last = useRef({ text: '', at: 0, busy: false, tick: 0 })

  const run = async (text) => {
    if (last.current.busy) return
    const now = Date.now()
    if (text === last.current.text && now - last.current.at < 4000) return // 같은 화면 연속 인식 방지
    last.current = { ...last.current, text, at: now, busy: true }
    // 통신이 끊겼으면 담당자 폰에 저장했다가 연결되면 보낸다 (F2-7). 유효시간은 찍은 시각 기준으로 확인.
    if (isOffline()) {
      const n = enqueue('scan', { text, activityId, staff: '현장 담당자' })
      setResult({ ok: true, status: 'queued', message: `통신이 끊겨 폰에 저장했습니다. 연결되면 자동으로 보냅니다 (전송 대기 ${n}건)` })
      last.current.busy = false
      return
    }
    const t0 = performance.now()
    const r = await verifyScan(text, activityId, '현장 담당자')
    r.ms = Math.round(performance.now() - t0)
    setResult(r)
    last.current.busy = false
    if (navigator.vibrate) navigator.vibrate(r.ok ? 80 : [60, 60, 60])
  }

  const onFrame = (video) => {
    if (!video.videoWidth) return
    const l = last.current
    if (++l.tick % 6) return // 약 0.1초마다 한 번만 읽기
    const w = 480
    const h = Math.round((video.videoHeight / video.videoWidth) * w)
    const c = canvasRef.current
    c.width = w; c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(video, 0, 0, w, h)
    const img = ctx.getImageData(0, 0, w, h)
    const code = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' })
    if (code && code.data) run(code.data)
  }

  const tryCaptured = () => {
    const raw = localStorage.getItem('hm-beta-captured')
    if (!raw) { setResult({ ok: false, status: 'invalid', message: '참여자 화면의 "시연용 도구"에서 먼저 QR을 캡처해 두세요' }); return }
    const cap = JSON.parse(raw)
    last.current.text = ''
    run(cap.text)
  }

  if (!activityId) {
    return (
      <div className="p-screen">
        <h2 className="p-title">현장 담당자</h2>
        <div className="seg"><button className={tab === 'scan' ? 'on' : ''} onClick={() => setTab('scan')}>QR 스캔</button><button className={tab === 'proxy' ? 'on' : ''} onClick={() => setTab('proxy')}>대리 등록·인증</button></div>
        {tab === 'proxy' ? <Proxy activities={activities} /> : <>
        <p className="p-sub">오늘 진행하는 활동을 고르세요</p>
        {activities.map((a) => (
          <button key={a.id} className="big-choice wide" onClick={() => setActivityId(a.id)}>
            <b>{a.title}</b>
            <small>{a.category} · {a.mode === 'startEnd' ? '시작·종료 2번 스캔' : '1번 스캔'} · {a.points.toLocaleString()}점</small>
          </button>
        ))}
        </>}
      </div>
    )
  }

  const act = getActivity(activityId)
  const st = result && (STATUS_STYLE[result.status] || STATUS_STYLE.invalid)
  const recent = db().log.filter((x) => x.activityId === activityId).slice(0, 6)

  return (
    <div className="p-screen">
      <button className="back" onClick={() => { setActivityId(''); setResult(null) }}>← 활동 다시 고르기</button>
      {net.scans > 0 && <div className="net-banner">전송 대기 {net.scans}건 · 연결되면 자동 전송</div>}
      <div className="act-head">
        <b>{act.title}</b>
        <small>{act.mode === 'startEnd' ? '시작할 때 한 번, 끝날 때 한 번 스캔' : '1인 1회 스캔'}</small>
      </div>

      {scanning
        ? <Camera facing="environment" onFrame={onFrame}><div className="scan-frame" /></Camera>
        : <div className="camera off">카메라 꺼짐</div>}
      <button className="link-btn" onClick={() => setScanning((s) => !s)}>{scanning ? '카메라 끄기' : '카메라 켜기'}</button>

      {result && (
        <div className={`result ${st.cls}`}>
          <div className="result-title">{st.title}</div>
          {result.user && <div className="result-name">{result.user.name} · {result.user.type}</div>}
          <div className="result-msg">{result.message}</div>
          {result.status !== 'queued' && result.user && <div className="result-msg">이름과 유형이 맞는지 눈으로 확인해 주세요</div>}
          {typeof result.ms === 'number' && <div className="result-ms">판정 {result.ms}ms (모의 서버, 목표 1초 안팎)</div>}
        </div>
      )}

      <details className="demo-box">
        <summary>시연용 도구</summary>
        <div className="row">
          <input className="p-input" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="QR 값 붙여넣기" />
          <button className="small-btn" onClick={() => { last.current.text = ''; run(manual) }}>확인</button>
        </div>
        <button className="link-btn" onClick={tryCaptured}>캡처해 둔 QR로 시도 (부정행위 시연)</button>
      </details>

      {recent.length > 0 && (
        <div className="rec-group">
          <div className="rec-head">최근 스캔</div>
          {recent.map((x, i) => (
            <div key={i} className={`rec small ${STATUS_STYLE[x.status]?.cls || ''}`}>
              <span>{new Date(x.at).toLocaleTimeString('ko-KR')} {x.userName || '-'}</span>
              <span>{STATUS_STYLE[x.status]?.title}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// 담당자 대리 등록·대리 인증 (F1-4, 필수): 스마트폰 사용이 어려운 분을 담당자가 대신 가입·인증
function Proxy({ activities }) {
  const [activityId, setActivityId] = useState(activities[0]?.id || '')
  const [q, setQ] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState('어업인')
  const [msg, setMsg] = useState(null)
  const users = db().users.filter((u) => !q || u.name.includes(q))
  const register = async () => {
    if (!name.trim()) return
    const u = await proxyRegister({ name, type })
    setMsg({ cls: 'ok', title: '대리 등록 완료', message: `${u.name} 님을 등록했습니다. 아래 목록에서 바로 대신 인증할 수 있습니다` })
    setName(''); setQ(u.name.replace(/ \(가상\)$/, ''))
  }
  const check = async (u) => {
    const r = await proxyCheckIn(u.id, activityId)
    const st = STATUS_STYLE[r.status] || STATUS_STYLE.invalid
    setMsg({ cls: st.cls, title: `${st.title} · 대리`, message: `${u.name}: ${r.message}` })
  }
  return (
    <>
      <p className="p-sub">휴대폰이 없거나 쓰기 어려운 분을 대신 등록하고 인증합니다. 대리 인증은 관리자 화면에 "대리"로 따로 표시됩니다.</p>
      {msg && <div className={`result ${msg.cls}`}><div className="result-title">{msg.title}</div><div className="result-msg">{msg.message}</div></div>}
      <h3 className="sec-title">새로 등록</h3>
      <input className="p-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="부를 이름 (가명)" />
      <select className="p-input" value={type} onChange={(e) => setType(e.target.value)}>{USER_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      <button className="big-btn primary" onClick={register}>대신 등록하기</button>
      <h3 className="sec-title">대신 인증</h3>
      <select className="p-input" value={activityId} onChange={(e) => setActivityId(e.target.value)}>{activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select>
      <input className="p-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름으로 찾기" />
      {users.map((u) => (
        <div key={u.id} className="rec">
          <div><div className="rec-title">{u.name}</div><div className="rec-date">{u.type}{u.proxyBy ? ' · 대리 등록' : ''}</div></div>
          <button className="small-btn" onClick={() => check(u)}>대신 인증</button>
        </div>
      ))}
      <p className="hint">본인 확인 방법(신분증 확인 등)은 결정 필요입니다.</p>
    </>
  )
}
