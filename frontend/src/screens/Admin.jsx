import { useState } from 'react'
import {
  apiUrl, addActivity, anomalies, applicantsOf, batchCheckIn, cancelEntry, cap, courseStatus, db, earnedThisYear,
  getActivity, getUser, isCancelled, ledgerOf, resetAll, reviewPhoto, scansOf, settings, updateSettings,
} from '../lib/mockServer.js'
import { useDb } from '../lib/useDb.js'

// 관리자 화면 (PC 기준). 참여자 로그인과 분리된 관리자 로그인(F1-5)을 거친다.
const TABS = ['사진 검토함', '이상 적립', '적립 내역', '사용자', '일괄 인증', '활동 관리', '교육 관리', '적립 기준', '기관 권한·통계']
const ADMIN_KEY = 'hm-admin-session'

export default function Admin() {
  useDb()
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(ADMIN_KEY) === '1')
  const [tab, setTab] = useState(TABS[0])
  const [confirmReset, setConfirmReset] = useState(false)
  const [userId, setUserId] = useState('')
  if (!authed) return <AdminLogin onDone={() => { sessionStorage.setItem(ADMIN_KEY, '1'); setAuthed(true) }} />
  const waiting = db().photos.filter((p) => p.status === '검토 대기').length
  const flags = anomalies().length
  const open = (id) => { setUserId(id); setTab('사용자') }
  return (
    <div className="admin">
      <aside className="admin-nav">
        <div className="admin-brand">관리자<small>운영 관리자 (모의)</small></div>
        {TABS.map((t) => (
          <button key={t} className={`nav-btn ${tab === t ? 'on' : ''}`} onClick={() => { setTab(t); setUserId('') }}>
            {t}
            {t === '사진 검토함' && waiting ? <span className="badge">{waiting}</span> : null}
            {t === '이상 적립' && flags ? <span className="badge">{flags}</span> : null}
            {t === '기관 권한·통계' ? <span className="badge gray">설계</span> : null}
          </button>
        ))}
        <button className="nav-btn" onClick={() => { sessionStorage.removeItem(ADMIN_KEY); setAuthed(false) }}>로그아웃</button>
        {confirmReset
          ? <button className="nav-btn danger" onClick={() => { resetAll(); setConfirmReset(false) }}>한 번 더 누르면 초기화</button>
          : <button className="nav-btn danger" onClick={() => setConfirmReset(true)}>모의 데이터 초기화</button>}
      </aside>
      <main className="admin-main">
        {tab === '사진 검토함' && <Review />}
        {tab === '이상 적립' && <Anomalies open={open} />}
        {tab === '적립 내역' && <Ledger />}
        {tab === '사용자' && (userId ? <UserDetail id={userId} onBack={() => setUserId('')} /> : <Users open={open} />)}
        {tab === '일괄 인증' && <Batch />}
        {tab === '활동 관리' && <Activities />}
        {tab === '교육 관리' && <Courses />}
        {tab === '적립 기준' && <Rules />}
        {tab === '기관 권한·통계' && <OrgDesign />}
      </main>
    </div>
  )
}

function AdminLogin({ onDone }) {
  return (
    <div className="admin-login">
      <div className="login-card">
        <h2>관리자 로그인</h2>
        <p className="muted">참여자 앱과 분리된 관리자 전용 로그인입니다. 계정 발급·인증 방식은 결정 필요입니다.</p>
        <label>아이디<input className="p-input" defaultValue="admin-demo" /></label>
        <label>비밀번호<input className="p-input" type="password" defaultValue="demo1234" /></label>
        <button className="small-btn ok wide" onClick={onDone}>로그인 (시연용 모의 계정)</button>
      </div>
    </div>
  )
}

function Review() {
  const photos = db().photos.slice().sort((a, b) => b.submittedAt - a.submittedAt)
  const waiting = photos.filter((p) => p.status === '검토 대기')
  const done = photos.filter((p) => p.status !== '검토 대기').slice(0, 10)
  return (
    <section>
      <h2>사진 검토함</h2>
      <p className="muted">AI 판정은 참고용입니다. 최종 판단은 관리자가 합니다. 이 초안의 AI 판정은 모의이며, 실제 AI API는 아직 연결하지 않았습니다 (사용할 API 결정 필요).</p>
      {waiting.length === 0 && <p className="empty">검토할 사진이 없습니다.</p>}
      {waiting.map((p) => <ReviewCard key={p.id} p={p} />)}
      {done.length > 0 && <>
        <h3>처리한 사진</h3>
        <table className="tbl">
          <thead><tr><th>제출</th><th>참여자</th><th>활동</th><th>결과</th></tr></thead>
          <tbody>{done.map((p) => (
            <tr key={p.id}><td>{new Date(p.submittedAt).toLocaleString('ko-KR')}</td><td>{getUser(p.userId)?.name}</td><td>{getActivity(p.activityId)?.title}</td><td>{p.status}{p.reason ? ` (${p.reason})` : ''}</td></tr>
          ))}</tbody>
        </table>
      </>}
    </section>
  )
}

function ReviewCard({ p }) {
  const user = getUser(p.userId)
  const prev = db().photos.filter((x) => x.userId === p.userId && x.id !== p.id && x.submittedAt < p.submittedAt).slice(-1)[0]
  const secs = Math.round((p.takenAt - p.shownAt) / 1000)
  const [reason, setReason] = useState('')
  return (
    <div className={`review ${p.ai?.level === '의심' ? 'suspect' : ''}`}>
      <div className="review-imgs">
        <figure><img src={p.image || apiUrl(p.imageUrl)} alt="이번 사진" /><figcaption>이번 사진</figcaption></figure>
        {/* 지난 사진 나란히 비교는 "제안" 항목 */}
        <figure>{prev ? <img src={prev.image || apiUrl(prev.imageUrl)} alt="지난 사진" /> : <div className="noimg">지난 사진 없음</div>}<figcaption>지난 사진 (제안 기능)</figcaption></figure>
      </div>
      <div className="review-info">
        <div><b>{user?.name}</b> · {user?.type}</div>
        <div>{getActivity(p.activityId)?.title}</div>
        <div>지시 동작: <b>{p.gesture}</b></div>
        <div>촬영까지 {secs}초 {p.ai?.late ? <span className="tag bad">제한 시간 초과</span> : <span className="tag">제한 {p.limitSec}초 이내</span>}</div>
        <div className={`ai-box ${p.ai?.level === '의심' ? 'bad' : ''}`}>
          <div className="ai-title">AI 판정 (모의) · 종합: {p.ai?.level}</div>
          {p.ai?.items.map((it) => <div key={it.label} className="ai-row"><span>{it.label}</span><span>{it.value}</span></div>)}
        </div>
        <div className="row">
          <button className="small-btn ok" onClick={() => reviewPhoto(p.id, true)}>승인 (적립)</button>
          <input className="p-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="반려 사유" />
          <button className="small-btn bad" onClick={() => reviewPhoto(p.id, false, reason)}>반려</button>
        </div>
      </div>
    </div>
  )
}

function Ledger() {
  const rows = db().ledger.slice().sort((a, b) => b.at - a.at)
  return (
    <section>
      <h2>적립 내역</h2>
      <p className="muted">부정적립이 확인되면 적립을 취소·환수합니다. 취소하면 참여자 기록에 "취소"로 남고 점수에서 빠집니다.</p>
      <table className="tbl">
        <thead><tr><th>일시</th><th>참여자</th><th>내용</th><th>구분</th><th>점수</th><th></th></tr></thead>
        <tbody>{rows.map((l) => (
          <tr key={l.id} className={l.type === '취소' ? 'dim' : ''}>
            <td>{new Date(l.at).toLocaleString('ko-KR')}</td>
            <td>{getUser(l.userId)?.name}</td>
            <td>{l.activityTitle}{l.memo ? <small className="muted"> · {l.memo}</small> : null}</td>
            <td>{l.type}</td>
            <td className="num">{l.points.toLocaleString()}</td>
            <td>{l.type === '적립' && !isCancelled(l.id) && <button className="small-btn bad" onClick={() => cancelEntry(l.id)}>취소·환수</button>}{isCancelled(l.id) && <small className="muted">취소됨</small>}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  )
}

function Activities() {
  const [f, setF] = useState({ title: '', category: '교육', mode: 'startEnd', points: 1000, place: '', region: '부산', perDay: 1, legalDuty: false, apply: true })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : ['points', 'perDay'].includes(k) ? Number(e.target.value) : e.target.value })
  const submit = () => {
    if (!f.title.trim()) return
    const s = new Date(); s.setHours(0, 0, 0, 0)
    const e = new Date(); e.setHours(23, 59, 0, 0)
    addActivity({ ...f, points: f.legalDuty ? 0 : f.points, title: `${f.title.trim()} (모의)`, start: s.getTime(), end: e.getTime() })
    setF({ ...f, title: '', place: '' })
  }
  return (
    <section>
      <h2>활동 관리</h2>
      <p className="muted">점수는 안내 자료의 부산형 검토안(확정 기준 아님) 기준입니다. 새로 등록하는 활동의 운영시간은 이 초안에서 "오늘 하루"로 둡니다. 법정 의무 활동은 출석만 기록하고 적립하지 않습니다.</p>
      <div className="form">
        <label>활동 이름<input className="p-input" value={f.title} onChange={set('title')} placeholder="예: 생존수영 실습" /></label>
        <label>유형<select className="p-input" value={f.category} onChange={set('category')}>{['교육', '체험', '캠페인', '사고예방', '자격'].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>인증 방식<select className="p-input" value={f.mode} onChange={set('mode')}>
          <option value="startEnd">QR 시작·종료 (교육·체험)</option>
          <option value="single">QR 1회 (캠페인)</option>
          <option value="photo">사진 인증 (담당자 없는 활동)</option>
        </select></label>
        <label>점수<input className="p-input" type="number" value={f.points} onChange={set('points')} /></label>
        <label>장소<input className="p-input" value={f.place} onChange={set('place')} placeholder="모의 장소" /></label>
        <label>지역<input className="p-input" value={f.region} onChange={set('region')} /></label>
        <label>하루 횟수 제한<input className="p-input" type="number" value={f.perDay} onChange={set('perDay')} /></label>
        <label className="check"><input type="checkbox" checked={f.legalDuty} onChange={set('legalDuty')} />법정 의무 (적립 제외)</label>
        <label className="check"><input type="checkbox" checked={f.apply} onChange={set('apply')} />참여 신청 받기</label>
        <button className="small-btn ok" onClick={submit}>등록</button>
      </div>
      <table className="tbl">
        <thead><tr><th>활동</th><th>유형</th><th>지역 · 일시</th><th>인증</th><th className="num">점수</th><th>하루 제한</th><th className="num">신청</th></tr></thead>
        <tbody>{db().activities.map((a) => (
          <tr key={a.id}><td>{a.title}{a.legalDuty ? <span className="tag bad"> 법정 의무</span> : null}{a.note ? <small className="warn-text"> · {a.note}</small> : null}</td><td>{a.category}</td><td>{a.region || '-'} · {new Date(a.start).toLocaleDateString('ko-KR')}</td><td>{{ startEnd: '시작·종료 QR', single: 'QR 1회', photo: '사진' }[a.mode]}</td><td className="num">{a.points.toLocaleString()}</td><td>{a.limitNote || `${a.perDay}회`}</td><td className="num">{a.apply ? applicantsOf(a.id).length : '-'}</td></tr>
        ))}</tbody>
      </table>
    </section>
  )
}

function Users({ open }) {
  return (
    <section>
      <h2>사용자</h2>
      <p className="muted">모두 가상 사용자입니다. 이름을 누르면 인증 시각·장소·기기를 볼 수 있습니다 (사용자별 인증기록).</p>
      <table className="tbl">
        <thead><tr><th>이름</th><th>유형</th><th>지역</th><th>가입</th><th className="num">올해 적립</th><th className="num">남은 한도</th><th className="num">인증 수</th></tr></thead>
        <tbody>{db().users.map((u) => {
          const y = earnedThisYear(u.id)
          return <tr key={u.id}><td><button className="txt-btn" onClick={() => open(u.id)}>{u.name}</button></td><td>{u.type}</td><td>{u.region || '-'}</td><td>{u.proxyBy ? '대리 등록' : '본인'}</td><td className="num">{y.toLocaleString()}</td><td className="num">{Math.max(0, cap() - y).toLocaleString()}</td><td className="num">{scansOf(u.id).length}</td></tr>
        })}</tbody>
      </table>
    </section>
  )
}

// 사용자별 인증기록 (F5-6, 필수): 계정별 인증 시각·장소·기기
function UserDetail({ id, onBack }) {
  const u = getUser(id)
  const scans = scansOf(id)
  const photos = db().photos.filter((p) => p.userId === id)
  const KIND = { start: '시작', end: '종료', single: '1회' }
  return (
    <section>
      <button className="txt-btn" onClick={onBack}>← 사용자 목록</button>
      <h2>{u.name} <small className="muted">{u.type} · {u.region || '-'}</small></h2>
      <p className="muted">로그인한 기기: {(u.devices || []).join(', ') || '없음'} {u.proxyBy ? `· ${u.proxyBy}가 대리 등록` : ''}</p>
      <div className="kpis">
        <div><span>올해 적립</span><b>{earnedThisYear(id).toLocaleString()}점</b></div>
        <div><span>남은 한도</span><b>{Math.max(0, cap() - earnedThisYear(id)).toLocaleString()}점</b></div>
        <div><span>QR·대리 인증</span><b>{scans.length}건</b></div>
        <div><span>사진 인증</span><b>{photos.length}건</b></div>
      </div>
      <h3>인증기록</h3>
      <table className="tbl">
        <thead><tr><th>시각</th><th>활동</th><th>구분</th><th>장소</th><th>기기</th><th>방식</th><th>담당</th></tr></thead>
        <tbody>
          {scans.length === 0 && <tr><td colSpan="7" className="muted">기록 없음</td></tr>}
          {scans.map((s) => <tr key={s.id}><td>{new Date(s.at).toLocaleString('ko-KR')}</td><td>{s.activityTitle || getActivity(s.activityId)?.title}</td><td>{KIND[s.kind]}</td><td>{s.place || '-'}</td><td>{s.device || '-'}</td><td>{s.via || 'QR'}</td><td>{s.staff}</td></tr>)}
          {photos.map((p) => <tr key={p.id}><td>{new Date(p.submittedAt).toLocaleString('ko-KR')}</td><td>{getActivity(p.activityId)?.title}</td><td>사진</td><td>-</td><td>-</td><td>사진</td><td>{p.status}</td></tr>)}
        </tbody>
      </table>
      <h3>적립 이력</h3>
      <table className="tbl">
        <thead><tr><th>일시</th><th>내용</th><th>구분</th><th className="num">점수</th></tr></thead>
        <tbody>{ledgerOf(id).map((l) => <tr key={l.id} className={l.type === '취소' ? 'dim' : ''}><td>{new Date(l.at).toLocaleString('ko-KR')}</td><td>{l.activityTitle}</td><td>{l.type}</td><td className="num">{l.points.toLocaleString()}</td></tr>)}</tbody>
      </table>
    </section>
  )
}

// 이상 적립 자동 분류 (F5-4, 필수)
function Anomalies({ open }) {
  const list = anomalies()
  return (
    <section>
      <h2>이상 적립</h2>
      <p className="muted">자동으로 분류한 의심 건입니다. 바로 취소하지 않고 관리자가 확인합니다. 분류 기준 수치(지금은 같은 기기 2계정 이상, {settings().nearMinutes}분 안에 다른 장소)는 결정 필요입니다.</p>
      {list.length === 0 && <p className="empty">의심 건이 없습니다.</p>}
      {list.length > 0 && (
        <table className="tbl">
          <thead><tr><th>분류</th><th>대상</th><th>이유</th><th>시각</th><th></th></tr></thead>
          <tbody>{list.map((a, i) => (
            <tr key={i}><td><span className="tag bad">{a.kind}</span></td><td>{a.who}</td><td>{a.detail}</td><td>{a.at ? new Date(a.at).toLocaleString('ko-KR') : '-'}</td>
              <td>{a.userIds?.[0] && <button className="small-btn" onClick={() => open(a.userIds[0])}>기록 보기</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  )
}

// 일괄 등록 (F5-7, 필수): 현장 참여자 명단을 골라 한 번에 인증 처리
function Batch() {
  const acts = db().activities.filter((a) => a.mode !== 'photo')
  const [activityId, setActivityId] = useState(acts[0]?.id || '')
  const [picked, setPicked] = useState([])
  const [out, setOut] = useState(null)
  const users = db().users
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const run = async () => { if (picked.length) { setOut(await batchCheckIn(picked, activityId)); setPicked([]) } }
  return (
    <section>
      <h2>일괄 인증</h2>
      <p className="muted">현장 출석부처럼 명단을 골라 한 번에 인증합니다. QR 인증과 같은 규칙(운영시간, 중복, 하루 제한, 연간 한도)을 거치며, 기록에는 "일괄"로 남습니다.</p>
      <div className="form">
        <label>활동<select className="p-input" value={activityId} onChange={(e) => setActivityId(e.target.value)}>{acts.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
        <button className="small-btn ok" onClick={run} disabled={!picked.length}>선택한 {picked.length}명 인증</button>
      </div>
      <table className="tbl">
        <thead><tr><th></th><th>이름</th><th>유형</th><th>이 활동 상태</th></tr></thead>
        <tbody>{users.map((u) => (
          <tr key={u.id} onClick={() => toggle(u.id)} className="pick"><td><input type="checkbox" readOnly checked={picked.includes(u.id)} /></td><td>{u.name}</td><td>{u.type}</td><td>{courseStatus(u.id, activityId) || '-'}</td></tr>
        ))}</tbody>
      </table>
      {out && <div className="form"><b>처리 결과</b>{out.map((r, i) => <div key={i}>{r.user?.name}: {r.message}</div>)}</div>}
    </section>
  )
}

// O1 교육 관리 (선택 기능, 모의 데이터): 신청, 출석, 수료 확인
function Courses() {
  const list = db().activities.filter((a) => a.category === '교육')
  return (
    <section>
      <h2>교육 관리</h2>
      <p className="muted">출석은 시작 스캔, 수료는 종료 스캔으로 확인합니다. 법정 의무교육은 출석만 기록하고 적립하지 않습니다.</p>
      {list.map((a) => {
        const ids = [...new Set([...applicantsOf(a.id).map((x) => x.userId), ...db().scans.filter((s) => s.activityId === a.id).map((s) => s.userId)])]
        const count = (st) => ids.filter((id) => courseStatus(id, a.id) === st).length
        return (
          <div key={a.id} className="course">
            <div className="course-head"><b>{a.title}</b>{a.legalDuty && <span className="tag bad">법정 의무 · 적립 제외</span>}<span className="muted">{new Date(a.start).toLocaleString('ko-KR')} · {a.place} · 정원 {a.capacity || '-'}명</span></div>
            <div className="kpis small"><div><span>신청</span><b>{ids.length}</b></div><div><span>출석 중</span><b>{count('출석')}</b></div><div><span>수료</span><b>{count('수료')}</b></div></div>
            {ids.length > 0 && <table className="tbl"><tbody>{ids.map((id) => <tr key={id}><td>{getUser(id)?.name}</td><td>{courseStatus(id, a.id)}</td></tr>)}</tbody></table>}
          </div>
        )
      })}
    </section>
  )
}

// 적립 기준 설정 (F5-8, 제안)
function Rules() {
  const s = settings()
  const num = (k) => (e) => updateSettings({ [k]: Math.max(0, Number(e.target.value) || 0) })
  return (
    <section>
      <h2>적립 기준</h2>
      <p className="muted">바꾸면 다음 인증부터 바로 적용됩니다. 값은 모두 예시이며, 연간 한도 12,000점만 OT에서 안내된 값입니다.</p>
      <div className="form">
        <label>연간 적립 한도 (점)<input className="p-input" type="number" value={s.annualCap} onChange={num('annualCap')} /></label>
        <label>하루 참여 프로그램 수 (결정 필요, 예시 3)<input className="p-input" type="number" value={s.dailyProgramLimit} onChange={num('dailyProgramLimit')} /></label>
        <label>이상 적립: 다른 장소 인증 간격 (분, 결정 필요)<input className="p-input" type="number" value={s.nearMinutes} onChange={num('nearMinutes')} /></label>
        <label>사진 촬영 제한 시간 (초, 결정 필요, 예시 30)<input className="p-input" type="number" value={s.photoLimitSec ?? 30} onChange={num('photoLimitSec')} /></label>
        <label>교육·체험 최소 참여 시간 (분, 0=검사 안 함, 결정 필요)<input className="p-input" type="number" value={s.minMinutes ?? 0} onChange={num('minMinutes')} /></label>
        <label className="check"><input type="checkbox" checked={!!s.useLocation} onChange={(e) => updateSettings({ useLocation: e.target.checked })} />위치 정보 사용 (결정 필요, 지금은 표시만 하고 쓰지 않음)</label>
      </div>
      <p className="muted">연간 한도의 기준 기간(1~12월인지)은 확인 필요입니다. 활동별 점수와 하루 횟수는 활동 관리에서 활동마다 정합니다.</p>
    </section>
  )
}

// D2 기관별 권한·통계: 안내 자료상 "설계만". 작동하지 않는 예시 화면.
function OrgDesign() {
  const roles = [
    ['해양수산부', '제도 설계·예산', '전체 통계 열람'],
    ['한국해양교통안전공단', '플랫폼 운영·실적 검증·지급·정산', '전체 관리, 사진 검토, 취소·환수'],
    ['참여 기관 (교육·체험 기관 등)', '자기 기관 활동 운영', '자기 기관 활동 등록, 현장 스캔, 자기 기관 통계'],
    ['현장 담당자', '현장 인증', '스캔, 대리 등록·인증만'],
  ]
  return (
    <section>
      <div className="design-only">설계 예시 · 이 화면은 작동하지 않습니다</div>
      <h2>기관 권한·통계</h2>
      <p className="muted">역할 구분은 OT 강의 내용(해수부: 제도·예산, 공단: 운영·검증·지급·정산)을 따랐습니다. 참여 기관의 범위와 권한 세부는 확인 필요입니다.</p>
      <table className="tbl">
        <thead><tr><th>역할</th><th>하는 일</th><th>볼 수 있는 것 / 할 수 있는 것</th></tr></thead>
        <tbody>{roles.map((r) => <tr key={r[0]}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody>
      </table>
      <h3>통계 화면 구성 (예시 틀)</h3>
      <div className="wire">
        {['기관별 참여자 수', '활동 유형별 적립 점수', '월별 적립 추이', '사용자 유형별 참여', '이상 적립 처리 현황', '예산 대비 지급'].map((t) => (
          <div key={t} className="wire-box"><b>{t}</b><div className="wire-bars"><i /><i /><i /><i /></div><small>예시 틀 · 데이터 없음</small></div>
        ))}
      </div>
    </section>
  )
}
