import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { makeQrText, secondsToNextChange, STEP_SEC } from '../lib/personalQr.js'
import {
  REMOTE, addUser, applicationsOf, balance, cap, courseStatus, db, earnedThisYear, earnedToday, getActivity,
  hasApplied, ledgerOf, loginUser, pendingPhotosOf, settings, submitPhoto, toggleApply, updateUser,
} from '../lib/mockServer.js'
import { useDb, useNow } from '../lib/useDb.js'
import { enqueue, isOffline, useOffline } from '../lib/offline.js'
import Camera from '../components/Camera.jsx'
import Icon from '../components/Icon.jsx'
import { grabFrame } from '../lib/image.js'

const SESSION_KEY = 'hm-beta-session'
const DEVICE_KEY = 'hm-device'
const USER_TYPES = ['지역주민', '학생', '어업인', '해양레저 이용자']
const FONT_ZOOM = { 1: 1, 2: 1.12, 3: 1.25 } // 글자 크기 조절 (OT 필수)
const MODE_LABEL = { startEnd: '시작·종료 QR 2번', single: 'QR 1번', photo: '사진 인증' }

// 손동작 예시. "미리 만든 20가지 조합에서 뽑기"는 아직 제안이라, 지금은 예시 몇 개만 둔다.
const GESTURES = [
  { icon: '✌️', text: '손가락 2개를 펴 주세요' },
  { icon: '🖐️', text: '손바닥을 활짝 펴 주세요' },
  { icon: '👍', text: '엄지를 올려 주세요' },
  { icon: '☝️', text: '검지 하나만 펴 주세요' },
  { icon: '👌', text: 'OK 모양을 만들어 주세요' },
]

const deviceId = () => {
  let d = localStorage.getItem(DEVICE_KEY)
  if (!d) { d = `dev-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; localStorage.setItem(DEVICE_KEY, d) }
  return d
}
const fmtDate = (ms) => new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })

export default function Participant() {
  useDb()
  const net = useOffline()
  const [userId, setUserId] = useState(() => {
    // 시연용: 주소에 ?as=u_fisher 처럼 붙이면 그 가상 사용자로 바로 시작
    const as = new URLSearchParams(location.search).get('as')
    if (as && !REMOTE && db().users.some((u) => u.id === as)) localStorage.setItem(SESSION_KEY, as)
    return localStorage.getItem(SESSION_KEY)
  })
  // 서버 모드: ?as= 로 열면 서버에서 그 사용자의 비밀 키를 받아 로그인
  useEffect(() => {
    const as = new URLSearchParams(location.search).get('as')
    if (REMOTE && as) loginUser(as, deviceId()).then((ok) => { if (ok) { localStorage.setItem(SESSION_KEY, as); setUserId(as) } })
  }, [])
  const user = userId && db().users.find((u) => u.id === userId)
  const [view, setView] = useState('home')
  const [param, setParam] = useState('')
  const go = (v, p = '') => { setView(v); setParam(p); window.scrollTo(0, 0) }

  // 자동 로그인 (OT 필수: 처음 한 번 인증 후 다시 묻지 않음). 로그인한 기기를 기록한다.
  const login = async (id) => { await loginUser(id, deviceId()); localStorage.setItem(SESSION_KEY, id); setUserId(id); go('home') }
  const logout = () => { localStorage.removeItem(SESSION_KEY); setUserId(null) }

  if (!user) return <SignUp onDone={login} />
  const mode = user.mode || 'simple'
  const home = () => go('home')

  let body
  if (view === 'photo') body = <PhotoAuth user={user} onBack={home} onDone={() => go('records')} />
  else if (view === 'records') body = <Records user={user} onBack={home} go={go} />
  else if (view === 'settings') body = <Settings user={user} onBack={home} logout={logout} />
  else if (view === 'activities') body = <Activities user={user} go={go} />
  else if (view === 'activity') body = <ActivityDetail user={user} id={param} onBack={() => go('activities')} />
  else if (view === 'edu') body = <Education user={user} go={go} />
  else if (view === 'convert') body = <Convert user={user} onBack={() => go('records')} />
  else body = mode === 'general' ? <GeneralHome user={user} go={go} /> : <SimpleHome user={user} go={go} />

  return (
    <div className={`p-root mode-${mode}`}>
      {(net.offline || net.photos > 0) && (
        <div className="net-banner"><Icon name="wifiOff" size={20} />{net.offline ? '통신 끊김' : '보내는 중'} · 전송 대기 {net.photos}건 (연결되면 자동 전송)</div>
      )}
      <div className="p-zoom" style={{ zoom: FONT_ZOOM[user.font || 1] }}>{body}</div>
      {mode === 'general' && <TabBar view={view} go={go} />}
    </div>
  )
}

function TabBar({ view, go }) {
  const tabs = [
    ['home', '홈', 'home'], ['activities', '활동', 'search'], ['edu', '교육', 'cap'], ['records', '기록', 'book'], ['settings', '내 정보', 'user'],
  ]
  const cur = view === 'activity' ? 'activities' : view === 'convert' ? 'records' : view
  return (
    <nav className="tabbar">
      {tabs.map(([v, label, icon]) => (
        <button key={v} className={cur === v ? 'on' : ''} onClick={() => go(v)}><Icon name={icon} size={24} /><span>{label}</span></button>
      ))}
    </nav>
  )
}

function SignUp({ onDone }) {
  const [type, setType] = useState('')
  const [name, setName] = useState('')
  const demoUsers = db().users
  const create = async () => onDone((await addUser({ name, type })).id)

  return (
    <div className="p-screen">
      <h1 className="p-title">해양안전 마일리지</h1>
      <p className="p-sub">어떤 분이신가요?</p>
      <div className="type-grid">
        {USER_TYPES.map((t) => (
          <button key={t} className={`big-choice ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t}</button>
        ))}
      </div>
      {type && (
        <>
          <label className="p-label">부를 이름 (가명으로 적어 주세요)
            <input className="p-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 바다사랑" />
          </label>
          <button className="big-btn primary" onClick={create}>시작하기</button>
          <p className="hint">한 번 시작하면 다음부터는 묻지 않고 바로 열립니다. 가입 항목(유형·이름 외)은 결정 필요이며, 베타에서는 실제 개인정보를 받지 않습니다.</p>
        </>
      )}
      <p className="hint">휴대폰 사용이 어려우면 현장 담당자가 대신 등록해 드립니다.</p>
      <details className="demo-box">
        <summary>시연용: 가상 사용자로 바로 시작</summary>
        {demoUsers.map((u) => (
          <button key={u.id} className="link-btn" onClick={() => onDone(u.id)}>{u.name} · {u.type}</button>
        ))}
      </details>
    </div>
  )
}

// 개인 QR: 휴대폰 안에서 비밀 키 + 현재 시각으로 생성 (서버 응답을 기다리지 않음)
function usePersonalQr(user) {
  const now = useNow(1000)
  const [qrText, setQrText] = useState('')
  const [qrImg, setQrImg] = useState('')
  const win = Math.floor(now / 1000 / STEP_SEC)
  useEffect(() => {
    let alive = true
    makeQrText(user).then(async (t) => {
      if (!alive) return
      setQrText(t)
      setQrImg(await QRCode.toDataURL(t, { margin: 1, width: 520, errorCorrectionLevel: 'M' }))
    })
    return () => { alive = false }
  }, [user.id, win])
  return { qrText, qrImg, left: secondsToNextChange(now) }
}

function DemoTools({ user }) {
  const { qrText } = usePersonalQr(user)
  const [copied, setCopied] = useState('')
  const demoCopy = async () => {
    try { await navigator.clipboard.writeText(qrText); setCopied('QR 값을 복사했습니다') } catch { setCopied(qrText) }
  }
  const demoCapture = () => {
    localStorage.setItem('hm-beta-captured', JSON.stringify({ text: qrText, at: Date.now(), name: user.name }))
    setCopied('지금 QR을 "캡처"해 두었습니다. 2분 뒤 담당자 화면에서 시도해 보세요')
  }
  return (
    <details className="demo-box">
      <summary>시연용 도구</summary>
      <button className="link-btn" onClick={demoCopy}>QR 값 복사 (카메라 없이 시연할 때)</button>
      <button className="link-btn" onClick={demoCapture}>지금 QR "캡처"해 두기 (부정행위 시연)</button>
      {copied && <p className="hint break">{copied}</p>}
    </details>
  )
}

function QrCard({ user, compact }) {
  const { qrImg, left } = usePersonalQr(user)
  const [big, setBig] = useState(false)
  const img = qrImg ? <img src={qrImg} alt="내 인증 QR" className="qr-img" /> : <div className="qr-img placeholder">QR 준비 중</div>
  const timer = <div className="qr-timer"><div className="qr-bar" style={{ width: `${(left / STEP_SEC) * 100}%` }} /></div>

  return (
    <>
      {compact && !big ? (
        <button className="qr-card compact" onClick={() => setBig(true)}>
          <div className="qr-mini">{img}</div>
          <div className="qr-side">
            <b>내 인증 QR</b>
            <span>담당자에게 보여주세요</span>
            {timer}
            <small>{left}초 뒤 교체 · 눌러서 크게</small>
          </div>
        </button>
      ) : (
        <div className="qr-card" onClick={compact ? () => setBig(false) : undefined}>
          {img}
          <p className="qr-say">이 화면을 담당자에게<br />보여주세요</p>
          {timer}
          <p className="qr-small">{left}초 뒤 새 QR로 바뀝니다<br />캡처한 QR은 곧 쓸 수 없어요</p>
        </div>
      )}
    </>
  )
}

function SimpleHome({ user, go }) {
  const year = earnedThisYear(user.id)
  const pending = pendingPhotosOf(user.id).length
  return (
    <div className="p-screen">
      <div className="p-top">
        <span className="p-hello">{user.name} 님</span>
        <button className="chip-btn" onClick={() => go('settings')} aria-label="설정"><Icon name="gear" size={22} />설정</button>
      </div>
      <QrCard user={user} />
      <div className="score-row">
        <div className="score"><span className="score-label">오늘</span><span className="score-num sun">+{earnedToday(user.id).toLocaleString()}점</span></div>
        <div className="score"><span className="score-label">올해</span><span className="score-num">{year.toLocaleString()}<small> / {cap().toLocaleString()}</small></span></div>
      </div>
      <button className="big-btn primary icon-btn" onClick={() => go('photo')}><Icon name="camera" />출항 전 안전확인 사진</button>
      <button className="big-btn icon-btn" onClick={() => go('records')}><Icon name="book" />내 점수 기록{pending ? ` (확인 중 ${pending}건)` : ''}</button>
      <p className="hint center-text">활동 찾기와 교육 신청은 설정에서 일반 모드로 바꾸면 보입니다</p>
      <DemoTools user={user} />
    </div>
  )
}

function YearBar({ user }) {
  const year = earnedThisYear(user.id)
  const c = cap()
  return (
    <div className="year-box">
      <div className="year-top"><span>올해 모은 점수</span><b>{year.toLocaleString()} / {c.toLocaleString()}점</b></div>
      <div className="year-bar"><div style={{ width: `${Math.min(100, (year / c) * 100)}%` }} /></div>
      <div className="year-foot">남은 한도 {Math.max(0, c - year).toLocaleString()}점 · 지금 점수 {balance(user.id).toLocaleString()}점</div>
    </div>
  )
}

function GeneralHome({ user, go }) {
  const apps = applicationsOf(user.id).map((a) => getActivity(a.activityId)).filter(Boolean).sort((a, b) => a.start - b.start)
  const recent = ledgerOf(user.id).slice(0, 3)
  return (
    <div className="p-screen">
      <div className="p-top">
        <span className="p-hello">{user.name} 님</span>
        <span className="mode-chip">일반 모드</span>
      </div>
      <QrCard user={user} compact />
      <YearBar user={user} />
      <div className="quick-row">
        <button onClick={() => go('photo')}><Icon name="camera" size={26} />안전확인 사진</button>
        <button onClick={() => go('activities')}><Icon name="search" size={26} />활동 찾기</button>
        <button onClick={() => go('edu')}><Icon name="cap" size={26} />교육 신청</button>
      </div>
      <h3 className="sec-title">내 일정</h3>
      {apps.length === 0 && <p className="hint">신청한 활동이 없습니다.</p>}
      {apps.map((a) => (
        <button key={a.id} className="list-card" onClick={() => go('activity', a.id)}>
          <b>{a.title}</b><span>{fmtDate(a.start)} · {a.place}</span>
          <em className="pill">{courseStatus(user.id, a.id) || '신청'}</em>
        </button>
      ))}
      <div className="sec-head"><h3 className="sec-title">최근 기록</h3><button className="link-btn" onClick={() => go('records')}>전체 보기</button></div>
      {recent.map((l) => <LedgerRow key={l.id} l={l} />)}
      <DemoTools user={user} />
    </div>
  )
}

function LedgerRow({ l }) {
  return (
    <div className={`rec rec-${l.type}`}>
      <div>
        <div className="rec-title">{l.activityTitle}</div>
        <div className="rec-date">{new Date(l.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {l.type}</div>
      </div>
      <div className="rec-pts">{l.type === '적립' ? '+' : '−'}{l.points.toLocaleString()}</div>
    </div>
  )
}

// O2 활동 관리 (선택 기능): 프로그램 검색, 참여 신청, 일정 확인. 지역별 모의 데이터.
function Activities({ user, go }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('전체')
  const [region, setRegion] = useState('전체')
  const all = db().activities
  const regions = ['전체', ...new Set(all.map((a) => a.region).filter((r) => r && r !== '전체'))]
  const list = all.filter((a) => (cat === '전체' || a.category === cat) && (region === '전체' || a.region === region || a.region === '전체') && (!q || `${a.title}${a.place}`.includes(q)))
    .sort((a, b) => a.start - b.start)
  return (
    <div className="p-screen">
      <h2 className="p-title">활동 찾기</h2>
      <label className="search-box"><Icon name="search" size={22} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="활동·장소 검색" /></label>
      <div className="chips">{['전체', '교육', '체험', '캠페인', '사고예방'].map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>
      <select className="p-input" value={region} onChange={(e) => setRegion(e.target.value)}>{regions.map((r) => <option key={r}>{r}</option>)}</select>
      {list.length === 0 && <p className="hint">찾는 활동이 없습니다.</p>}
      {list.map((a) => (
        <button key={a.id} className="list-card" onClick={() => go('activity', a.id)}>
          <b>{a.title}</b>
          <span>{a.category} · {a.region} · {fmtDate(a.start)}</span>
          <em className={`pill ${a.legalDuty ? 'muted-pill' : ''}`}>{a.legalDuty ? '적립 제외' : `${a.points.toLocaleString()}점`}</em>
          {hasApplied(user.id, a.id) && <span className="applied">신청함</span>}
        </button>
      ))}
    </div>
  )
}

function ActivityDetail({ user, id, onBack }) {
  const a = getActivity(id)
  if (!a) return <div className="p-screen"><button className="back" onClick={onBack}>← 목록</button><p>활동을 찾을 수 없습니다.</p></div>
  const applied = hasApplied(user.id, a.id)
  const status = courseStatus(user.id, a.id)
  const rows = [
    ['유형', a.category], ['장소', a.place], ['일시', `${fmtDate(a.start)} ~ ${new Date(a.end).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`],
    ['점수', a.legalDuty ? '적립 제외 (법정 의무)' : `${a.points.toLocaleString()}점`], ['인증 방법', MODE_LABEL[a.mode]], ['횟수 제한', a.limitNote || `하루 ${a.perDay}회`],
  ]
  if (a.capacity) rows.push(['정원 (모의)', `${a.capacity}명`])
  return (
    <div className="p-screen">
      <button className="back" onClick={onBack}>← 목록</button>
      <h2 className="p-title">{a.title}</h2>
      {a.desc && <p className="p-sub">{a.desc}</p>}
      <div className="info-table">{rows.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      {a.note && <p className="hint warn-text">※ {a.note}</p>}
      {status && <p className="status-line">내 상태: <b>{status}</b></p>}
      {a.apply
        ? <button className={`big-btn ${applied ? '' : 'primary'}`} onClick={() => toggleApply(user.id, a.id)}>{applied ? '신청 취소' : '참여 신청'}</button>
        : <p className="hint">신청 없이 현장에서 QR만 보여주면 됩니다.</p>}
      <p className="hint">현장에서는 홈의 내 QR을 담당자에게 보여주세요.{a.mode === 'startEnd' ? ' 시작과 끝에 한 번씩 스캔해야 적립됩니다.' : ''}</p>
    </div>
  )
}

// O1 교육 관리 (선택 기능): 교육 신청 → 출석(시작 스캔) → 수료(종료 스캔). 모의 데이터.
function Education({ user, go }) {
  const list = db().activities.filter((a) => a.category === '교육').sort((a, b) => a.start - b.start)
  return (
    <div className="p-screen">
      <h2 className="p-title">교육</h2>
      <div className="steps"><span>신청</span><i>→</i><span>출석<br /><small>시작 스캔</small></span><i>→</i><span>수료<br /><small>종료 스캔</small></span></div>
      {list.map((a) => {
        const st = courseStatus(user.id, a.id)
        return (
          <div key={a.id} className="list-card static">
            <b>{a.title}</b>
            <span>{fmtDate(a.start)} · {a.place}</span>
            <span>{a.legalDuty ? '법정 의무교육 · 적립 제외' : `${a.points.toLocaleString()}점`}</span>
            <div className="row">
              {st ? <em className="pill on">{st}</em> : null}
              {st === '' || st === '신청'
                ? <button className="small-btn" onClick={() => toggleApply(user.id, a.id)}>{st === '신청' ? '신청 취소' : '신청하기'}</button>
                : null}
              <button className="link-btn" onClick={() => go('activity', a.id)}>자세히</button>
            </div>
          </div>
        )
      })}
      <p className="hint">수료증 발급 여부와 온라인교육 인증 방법은 확인 필요입니다.</p>
    </div>
  )
}

function PhotoAuth({ user, onBack, onDone }) {
  const activity = getActivity('a_check')
  const gesture = useMemo(() => GESTURES[Math.floor(Math.random() * GESTURES.length)], [])
  const shownAt = useRef(Date.now())
  const videoRef = useRef(null)
  const now = useNow(250)
  const [done, setDone] = useState(null)
  const limitSec = settings().photoLimitSec || 30 // 제한 시간 수치는 결정 필요 (관리자 적립 기준에서 변경)
  const left = Math.max(0, limitSec - Math.floor((now - shownAt.current) / 1000))

  const shoot = async () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const { dataUrl, hash } = grabFrame(v)
    const payload = {
      userId: user.id, activityId: activity.id, gesture: gesture.text, image: dataUrl, hash,
      shownAt: shownAt.current, takenAt: Date.now(), limitSec,
    }
    // 통신이 끊겼으면 폰에 저장했다가 연결되면 보낸다 (F2-7)
    if (isOffline()) setDone({ queued: enqueue('photo', payload) })
    else setDone(await submitPhoto(payload))
  }

  if (done) {
    return (
      <div className="p-screen center">
        <div className="done-mark"><Icon name="check" size={84} /></div>
        <h2 className="p-title">제출 완료</h2>
        <p className="p-sub">{done.queued ? `통신이 연결되면 자동으로 보냅니다 (전송 대기 ${done.queued}건). ` : ''}담당자 확인 후 {activity.points}점이 적립됩니다.</p>
        <button className="big-btn primary" onClick={onDone}>내 점수 기록 보기</button>
        <button className="big-btn" onClick={onBack}>처음으로</button>
      </div>
    )
  }

  return (
    <div className="p-screen">
      <button className="back" onClick={onBack}>← 처음으로</button>
      <div className="gesture">
        <span className="gesture-icon">{gesture.icon}</span>
        <span className="gesture-text">{gesture.text}</span>
      </div>
      <p className="hint">구명조끼와 손이 보이게 찍어 주세요. 얼굴은 찍지 않아도 됩니다.</p>
      <Camera facing="environment" onVideo={(v) => { videoRef.current = v }}>
        <div className="guide-box" />
      </Camera>
      <p className={`limit ${left <= 5 ? 'warn' : ''}`}>{left > 0 ? `${left}초 안에 찍어 주세요` : '시간이 지났습니다. 찍으면 관리자에게 "시간 초과"로 표시됩니다'}</p>
      <button className="big-btn primary" onClick={shoot}>찍고 제출하기</button>
      {activity.note && <p className="hint warn-text">※ {activity.note}</p>}
    </div>
  )
}

function Records({ user, onBack, go }) {
  const rows = ledgerOf(user.id)
  const photos = db().photos.filter((p) => p.userId === user.id && p.status !== '승인').sort((a, b) => b.submittedAt - a.submittedAt)
  const simple = (user.mode || 'simple') === 'simple'
  return (
    <div className="p-screen">
      {simple && <button className="back" onClick={onBack}>← 처음으로</button>}
      <h2 className="p-title">내 점수 기록</h2>
      <YearBar user={user} />
      {photos.length > 0 && (
        <div className="rec-group">
          <div className="rec-head">확인 중인 사진</div>
          {photos.map((p) => (
            <div key={p.id} className={`rec ${p.status === '반려' ? 'rec-bad' : 'rec-wait'}`}>
              <span>{getActivity(p.activityId)?.title}</span>
              <span>{p.status === '반려' ? `반려: ${p.reason}` : '확인 중'}</span>
            </div>
          ))}
        </div>
      )}
      <div className="rec-group">
        <div className="rec-head">적립 · 사용 · 취소</div>
        {rows.length === 0 && <p className="hint">아직 기록이 없습니다.</p>}
        {rows.map((l) => <LedgerRow key={l.id} l={l} />)}
      </div>
      <button className="big-btn icon-btn" onClick={() => go('convert')}><Icon name="swap" />수협 포인트로 바꾸기</button>
    </div>
  )
}

// D1 수협 포인트 전환: 안내 자료상 "설계만". 실제로 전환되지 않는 예시 화면.
function Convert({ user, onBack }) {
  return (
    <div className="p-screen">
      <button className="back" onClick={onBack}>← 기록</button>
      <div className="design-only">설계 예시 · 실제로 전환되지 않습니다</div>
      <h2 className="p-title">수협 포인트 전환</h2>
      <div className="info-table">
        <div><span>지금 점수</span><b>{balance(user.id).toLocaleString()}점</b></div>
        <div><span>전환 비율</span><b>확인 필요</b></div>
        <div><span>최소 전환 단위</span><b>확인 필요</b></div>
      </div>
      <div className="steps vertical">
        <span>1. 전환할 점수 입력</span>
        <span>2. 본인 확인</span>
        <span>3. 수협 시스템에 전환 요청 (실제 시스템 연동 없음)</span>
        <span>4. 결과 안내, 기록에 '사용'으로 남김</span>
      </div>
      <button className="big-btn" disabled>전환 신청 (설계만)</button>
      <p className="hint">공모전 규칙에 따라 실제 수협 시스템과 개인정보는 쓰지 않습니다. OT에서 이 기능은 생략해도 된다고 안내했습니다.</p>
    </div>
  )
}

function Settings({ user, onBack, logout }) {
  const [name, setName] = useState(user.name.replace(/ \(가상\)$/, ''))
  const net = useOffline()
  const mode = user.mode || 'simple'
  const font = user.font || 1
  return (
    <div className="p-screen">
      {mode === 'simple' && <button className="back" onClick={onBack}>← 처음으로</button>}
      <h2 className="p-title">내 정보 · 설정</h2>

      <h3 className="sec-title">화면 모드</h3>
      <div className="type-grid">
        <button className={`big-choice wide ${mode === 'simple' ? 'on' : ''}`} onClick={() => updateUser(user.id, { mode: 'simple' })}>간편 모드<small>큰 글씨, 큰 버튼 2개</small></button>
        <button className={`big-choice wide ${mode === 'general' ? 'on' : ''}`} onClick={() => updateUser(user.id, { mode: 'general' })}>일반 모드<small>활동 찾기, 교육, 일정</small></button>
      </div>

      <h3 className="sec-title">글자 크기</h3>
      <div className="font-row">
        {[1, 2, 3].map((f) => (
          <button key={f} className={`big-choice ${font === f ? 'on' : ''}`} onClick={() => updateUser(user.id, { font: f })}>
            <span style={{ fontSize: `${[18, 22, 26][f - 1]}px` }}>가</span><small>{['보통', '크게', '아주 크게'][f - 1]}</small>
          </button>
        ))}
      </div>

      <h3 className="sec-title">내 정보</h3>
      <label className="p-label">부를 이름 (가명)
        <input className="p-input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => updateUser(user.id, { name: `${name.trim() || '이름 없음'} (가상)` })} />
      </label>
      <label className="p-label">사용자 유형
        <select className="p-input" value={user.type} onChange={(e) => updateUser(user.id, { type: e.target.value })}>{USER_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      </label>
      <div className="info-table">
        <div><span>로그인</span><b>이 기기에서 자동 로그인 중</b></div>
        <div><span>전송 대기</span><b>{net.photos}건</b></div>
        <div><span>가입 항목</span><b>결정 필요</b></div>
      </div>
      <button className="link-btn" onClick={logout}>다른 사용자로 (시연용)</button>
    </div>
  )
}
