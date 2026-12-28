// 모의 서버 (1차 초안 전용)
// 실제 서비스에서는 Spring Boot 서버 + 관계형 DB가 이 역할을 맡는다.
// 지금은 브라우저 localStorage에 저장하므로 "같은 브라우저의 여러 탭" 사이에서만 데이터가 공유된다.
// (휴대폰 1대 + PC 1대처럼 서로 다른 기기 간 연동은 Spring Boot 단계에서 완성)
//
// 모든 데이터는 모의 데이터다. 실제 개인정보를 넣지 않는다.

import { codeFor, isFresh, parseQrText } from './personalQr.js'

const KEY = 'hm-beta-db-v3'
export const ANNUAL_CAP = 12000 // OT 강의: 연간 최대 12,000점. 기준 기간(1~12월인지)은 확인 필요
// 적립 기준 (F5-8, 관리자가 바꿀 수 있음). 하루 참여 프로그램 수는 OT 요구사항이지만 수치는 결정 필요 → 예시값 3
export const settings = () => db().settings
export const cap = () => db().settings.annualCap

const listeners = new Set()
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
function emit() { listeners.forEach((fn) => fn()) }
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) emit() })
}

const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`
const randSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

function todayAt(h, m = 0) {
  const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime()
}
const DAY = 86400000

function dayAt(offsetDays, h, m = 0) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays); d.setHours(h, m, 0, 0); return d.getTime()
}

function seed() {
  // 기기 식별값: 이상 적립(한 기기 여러 계정) 시연을 위해 주민 C와 레저 D가 같은 기기를 쓴 것으로 둔다.
  const users = [
    { id: 'u_fisher', name: '어업인 A (가상)', type: '어업인', region: '부산 영도구', secret: randSecret(), devices: ['dev-A1'], mode: 'simple', font: 1 },
    { id: 'u_student', name: '학생 B (가상)', type: '학생', region: '부산 사하구', secret: randSecret(), devices: ['dev-B2'], mode: 'general', font: 1 },
    { id: 'u_resident', name: '지역주민 C (가상)', type: '지역주민', region: '부산 수영구', secret: randSecret(), devices: ['dev-C3'], mode: 'simple', font: 1 },
    { id: 'u_leisure', name: '레저 이용자 D (가상)', type: '해양레저 이용자', region: '부산 해운대구', secret: randSecret(), devices: ['dev-C3'], mode: 'general', font: 1 },
  ]
  // 점수는 안내 자료의 "부산형 시범운영 검토안"(확정 기준 아님)을 따른다. 장소·일정은 모두 모의.
  const activities = [
    { id: 'a_edu', title: '해양안전 집합교육 (모의)', category: '교육', mode: 'startEnd', points: 1000, region: '부산 영도구', place: '영도 ○○교육장 (모의)', start: dayAt(0, 0), end: dayAt(0, 23, 59), perDay: 1, apply: true, capacity: 40, desc: '구명조끼 착용법, 해상 사고 시 행동 요령 (모의 교육 과정)' },
    { id: 'a_exp', title: '구명뗏목·VR 체험 (모의)', category: '체험', mode: 'startEnd', points: 1000, region: '부산 해운대구', place: '해운대 ○○체험관 (모의)', start: dayAt(0, 0), end: dayAt(0, 23, 59), perDay: 1, apply: true, capacity: 20, desc: '구명뗏목 탑승과 VR 해상 사고 체험 (모의)' },
    { id: 'a_camp', title: '해수욕장 안전 캠페인 (모의)', category: '캠페인', mode: 'single', points: 500, region: '부산 수영구', place: '○○해수욕장 (모의)', start: dayAt(0, 0), end: dayAt(0, 23, 59), perDay: 1, limitNote: '행사당 1인 1회', desc: '물놀이 안전 수칙 캠페인 참여 (모의)' },
    // 담당자가 없는 활동: 사진 인증. 구명조끼 착용이 적립 대상인지는 "확인 필요" (법정 의무와 충돌 가능)
    { id: 'a_check', title: '출항 전 안전확인 사진 (모의)', category: '사고예방', mode: 'photo', points: 100, region: '전체', place: '선착장', start: dayAt(0, 0), end: dayAt(0, 23, 59), perDay: 1, limitNote: '1일 1회', note: '구명조끼 착용 적립 대상 여부 확인 필요', desc: '출항 전에 구명조끼를 입고 지시된 손동작과 함께 사진을 찍습니다' },
    { id: 'a_swim', title: '생존수영 실습 (모의)', category: '체험', mode: 'startEnd', points: 1000, region: '부산 사하구', place: '다대포 ○○수영장 (모의)', start: dayAt(2, 10), end: dayAt(2, 12), perDay: 1, limitNote: '수중 실습 1일 1회', apply: true, capacity: 15, desc: '물에 빠졌을 때 오래 떠 있는 법 실습 (모의). 아직 운영시간이 아니라 스캔하면 거부됩니다' },
    { id: 'a_edu2', title: '수상레저 안전교육 (모의)', category: '교육', mode: 'startEnd', points: 1000, region: '부산 수영구', place: '수영만 ○○센터 (모의)', start: dayAt(5, 14), end: dayAt(5, 17), perDay: 1, apply: true, capacity: 30, desc: '수상레저 기구 안전 수칙 (모의)' },
    // 법정 의무교육은 적립 제외 (안내 자료). 출석은 기록하되 점수는 주지 않는 예시.
    { id: 'a_legal', title: '어선원 법정 안전교육 (모의)', category: '교육', mode: 'startEnd', points: 0, legalDuty: true, region: '부산 영도구', place: '영도 ○○교육장 (모의)', start: dayAt(0, 0), end: dayAt(0, 23, 59), perDay: 1, apply: true, capacity: 40, desc: '법정 의무교육 예시. 출석은 기록하지만 마일리지는 적립하지 않습니다' },
  ]
  const now = Date.now()
  const ledger = [
    { id: uid('l'), userId: 'u_fisher', activityTitle: '해양안전 온라인교육 (모의 지난 기록)', type: '적립', points: 500, at: now - 20 * DAY },
    { id: uid('l'), userId: 'u_fisher', activityTitle: '출항 전 안전확인 (모의 지난 기록)', type: '적립', points: 100, at: now - 3 * DAY },
    { id: uid('l'), userId: 'u_fisher', activityTitle: '사용 예시 (모의, 사용처 확인 필요)', type: '사용', points: 300, at: now - 2 * DAY },
    { id: uid('l'), userId: 'u_student', activityTitle: '해양안전 온라인교육 (모의 지난 기록)', type: '적립', points: 500, at: now - 9 * DAY },
  ]
  // 이상 적립 시연용 지난 스캔: 학생 B가 25분 사이에 멀리 떨어진 두 곳에서 인증됨
  const scans = [
    { id: uid('s'), userId: 'u_student', activityId: 'past_1', activityTitle: '연안 정화 캠페인 (모의 지난 기록)', kind: 'single', place: '기장 ○○항 (모의)', at: now - 26 * 3600000, staff: '현장 담당자', device: 'dev-B2', via: 'QR' },
    { id: uid('s'), userId: 'u_student', activityId: 'past_2', activityTitle: '물놀이 안전 캠페인 (모의 지난 기록)', kind: 'single', place: '다대포 ○○해변 (모의)', at: now - 26 * 3600000 + 25 * 60000, staff: '현장 담당자', device: 'dev-B2', via: 'QR' },
    { id: uid('s'), userId: 'u_resident', activityId: 'past_3', activityTitle: '해수욕장 안전 캠페인 (모의 지난 기록)', kind: 'single', place: '○○해수욕장 (모의)', at: now - 50 * 3600000, staff: '현장 담당자', device: 'dev-C3', via: 'QR' },
    { id: uid('s'), userId: 'u_leisure', activityId: 'past_3', activityTitle: '해수욕장 안전 캠페인 (모의 지난 기록)', kind: 'single', place: '○○해수욕장 (모의)', at: now - 50 * 3600000 + 3 * 60000, staff: '현장 담당자', device: 'dev-C3', via: 'QR' },
  ]
  const applications = [
    { id: uid('ap'), userId: 'u_fisher', activityId: 'a_edu', at: now - 4 * DAY },
    { id: uid('ap'), userId: 'u_student', activityId: 'a_swim', at: now - 1 * DAY },
  ]
  return {
    users, activities, scans, ledger, photos: [], log: [], applications,
    // photoLimitSec(사진 제한 시간), minMinutes(최소 참여 시간, 0=끔), useLocation(위치 정보)은 모두 결정 필요 → 설정값으로 둠
    settings: { annualCap: ANNUAL_CAP, dailyProgramLimit: 3, nearMinutes: 60, photoLimitSec: 30, minMinutes: 0, useLocation: false },
  }
}

// ---------- 서버 모드 ----------
// `npm run dev:server` 로 열면(VITE_USE_SERVER=1) 이 파일의 모의 서버 대신 Spring Boot 서버(backend/)를 쓴다.
// 화면은 2초마다 서버에 "바뀐 게 있나"를 묻고 바뀌었을 때만 새 상태를 받는다 → 폰과 PC가 같은 데이터를 본다.
// 서버 없이 링크로 열면 지금처럼 브라우저 안의 모의 서버로 동작한다.
export const REMOTE = import.meta.env?.VITE_USE_SERVER === '1'
const API = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '')
export const apiUrl = (path) => `${API}${path}`
const SECRETS_KEY = 'hm-secrets' // 이 폰에서 로그인한 사용자의 비밀 키 (서버는 다른 화면에 비밀 키를 보내지 않음)
const secrets = () => { try { return JSON.parse(localStorage.getItem(SECRETS_KEY)) || {} } catch { return {} } }
const keepSecret = (id, secret) => { const m = secrets(); m[id] = secret; localStorage.setItem(SECRETS_KEY, JSON.stringify(m)) }
export let serverStatus = REMOTE ? 'connecting' : 'off'

let remote = { version: 0, users: [], activities: [], scans: [], ledger: [], photos: [], log: [], applications: [], anomalies: [],
  settings: { annualCap: ANNUAL_CAP, dailyProgramLimit: 3, nearMinutes: 60, photoLimitSec: 30, minMinutes: 0, useLocation: false } }

async function pull() {
  try {
    const r = await fetch(apiUrl(`/api/state?since=${remote.version}`))
    if (r.status === 304) { if (serverStatus !== 'ok') { serverStatus = 'ok'; emit() } return }
    if (!r.ok) throw new Error(r.status)
    const st = await r.json()
    const sec = secrets()
    st.users.forEach((u) => { if (sec[u.id]) u.secret = sec[u.id] })
    remote = st
    serverStatus = 'ok'
    emit()
  } catch {
    if (serverStatus !== 'down') { serverStatus = 'down'; emit() }
  }
}
async function call(method, path, body) {
  const r = await fetch(apiUrl(path), { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  if (!r.ok) throw new Error(`서버 오류 ${r.status}`)
  const out = r.status === 204 ? null : await r.json()
  await pull()
  return out
}
if (REMOTE && typeof window !== 'undefined') { pull(); setInterval(pull, 2000) }

let cache = null
export function db() {
  if (REMOTE) return remote
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY)) } catch { cache = null }
  if (!cache) { cache = seed(); save() }
  return cache
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(cache))
  emit()
}
export function reload() { if (REMOTE) { pull(); return } cache = null; emit() }
export async function resetAll() { if (REMOTE) return call('POST', '/api/reset'); cache = seed(); save() }

// ---------- 조회 ----------
export const getUser = (id) => db().users.find((u) => u.id === id)
export const getActivity = (id) => db().activities.find((a) => a.id === id)

const startOfYear = () => new Date(new Date().getFullYear(), 0, 1).getTime()
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }

// 연간 한도 계산: 올해 적립 - 올해 적립 취소 (사용은 한도 계산에 넣지 않음)
export function earnedThisYear(userId) {
  const y = startOfYear()
  return db().ledger.filter((l) => l.userId === userId && l.at >= y).reduce((s, l) => {
    if (l.type === '적립') return s + l.points
    if (l.type === '취소') return s - l.points
    return s
  }, 0)
}
export function balance(userId) {
  return db().ledger.filter((l) => l.userId === userId).reduce((s, l) => {
    if (l.type === '적립') return s + l.points
    return s - l.points // 사용, 취소
  }, 0)
}
export function earnedToday(userId) {
  const d = startOfDay()
  return db().ledger.filter((l) => l.userId === userId && l.at >= d && l.type === '적립').reduce((s, l) => s + l.points, 0)
}
export const ledgerOf = (userId) => db().ledger.filter((l) => l.userId === userId).sort((a, b) => b.at - a.at)
export const pendingPhotosOf = (userId) => db().photos.filter((p) => p.userId === userId && p.status === '검토 대기')

// ---------- 적립 (서버 규칙) ----------
function credit(user, activity, memo) {
  const d = db()
  const today = startOfDay()
  const countToday = d.ledger.filter((l) => l.userId === user.id && l.activityId === activity.id && l.type === '적립' && l.at >= today).length
  if (activity.perDay && countToday >= activity.perDay) {
    return { ok: false, status: 'limit', message: `오늘 이 활동은 이미 ${activity.perDay}회 적립됐습니다` }
  }
  const remain = cap() - earnedThisYear(user.id)
  if (remain <= 0) return { ok: false, status: 'cap', message: `연간 적립 한도(${cap().toLocaleString()}점)에 도달했습니다` }
  const points = Math.min(activity.points, remain)
  const entry = { id: uid('l'), userId: user.id, activityId: activity.id, activityTitle: activity.title, type: '적립', points, at: Date.now(), memo }
  d.ledger.push(entry)
  return { ok: true, status: 'credited', points, partial: points < activity.points, entry }
}

// ---------- 인증 공통 규칙 (QR 스캔, 대리 인증, 일괄 인증이 같은 규칙을 쓴다) ----------
function startOfDayOf(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }

function checkIn(user, activity, { at = Date.now(), staff = '담당자', via = 'QR', device } = {}) {
  const d = db()
  if (at < activity.start || at > activity.end) return { ok: false, status: 'outside', user, message: '활동 운영시간이 아닙니다' }
  if (activity.mode === 'photo') return { ok: false, status: 'invalid', user, message: '이 활동은 사진 인증 활동입니다' }

  const mine = d.scans.filter((s) => s.userId === user.id && s.activityId === activity.id)
  let kind
  if (activity.mode === 'single') {
    if (mine.length) return { ok: false, status: 'duplicate', user, message: '이미 인증했습니다 (1인 1회)' }
    kind = 'single'
  } else {
    const hasStart = mine.some((s) => s.kind === 'start')
    const hasEnd = mine.some((s) => s.kind === 'end')
    if (hasStart && hasEnd) return { ok: false, status: 'duplicate', user, message: '이미 시작·종료 인증을 마쳤습니다' }
    kind = hasStart ? 'end' : 'start'
    // 최소 참여 시간 (결정 필요, 0이면 검사 안 함)
    const min = d.settings.minMinutes || 0
    const st = mine.find((s) => s.kind === 'start')
    if (st && min > 0 && at - st.at < min * 60000) return { ok: false, status: 'tooshort', user, message: `최소 참여 시간(${min}분)이 지나지 않았습니다` }
  }
  // 하루 참여 프로그램 수 제한 (OT). 새 프로그램을 시작할 때만 센다.
  if (kind !== 'end') {
    const day = startOfDayOf(at)
    const others = new Set(d.scans.filter((s) => s.userId === user.id && s.at >= day && s.activityId !== activity.id).map((s) => s.activityId))
    const limit = d.settings.dailyProgramLimit
    if (limit && others.size >= limit) return { ok: false, status: 'daylimit', user, message: `오늘 참여 가능한 프로그램 수(${limit}개)를 넘었습니다` }
  }
  d.scans.push({ id: uid('s'), userId: user.id, activityId: activity.id, activityTitle: activity.title, kind, at, staff, place: activity.place, device: device || user.devices?.[0] || '-', via })
  if (kind === 'start') return { ok: true, status: 'start', user, message: '시작 인증 완료. 끝날 때 한 번 더 스캔하세요' }
  if (activity.legalDuty) return { ok: true, status: 'excluded', user, message: '출석 기록 완료. 법정 의무교육이라 적립하지 않습니다' }
  const c = credit(user, activity, `${via} 인증${kind === 'end' ? ' (시작·종료)' : ''}`)
  return { ...c, user, message: c.ok ? `${c.points.toLocaleString()}점 적립${c.partial ? ' (연간 한도까지만)' : ''}` : c.message }
}

function writeLog(activityId, staff, result, extra = {}) {
  const d = db()
  d.log.unshift({ at: Date.now(), activityId, staff, status: result.status, userId: result.user?.id, userName: result.user?.name, message: result.message, ...extra })
  d.log = d.log.slice(0, 200)
}

// ---------- 담당자 스캔 검증 (확정: 담당자가 참여자 개인 QR을 스캔) ----------
// scannedAt: 오프라인에서 저장했다가 나중에 보내는 경우, 스캔한 시각 기준으로 유효시간을 본다.
export async function verifyScan(qrText, activityId, staffName = '담당자', scannedAt = Date.now()) {
  if (REMOTE) return call('POST', '/api/scan', { text: qrText, activityId, staff: staffName, scannedAt })
  const activity = getActivity(activityId)
  const result = await (async () => {
    if (!activity) return { ok: false, status: 'invalid', message: '활동을 먼저 고르세요' }
    const p = parseQrText(qrText)
    if (!p) return { ok: false, status: 'invalid', message: '이 앱의 QR이 아닙니다' }
    const user = getUser(p.userId)
    if (!user) return { ok: false, status: 'invalid', message: '등록되지 않은 사용자입니다' }
    const expected = await codeFor(user.secret, user.id, p.win)
    if (expected !== p.code) return { ok: false, status: 'invalid', user, message: '위조된 QR입니다' }
    if (!isFresh(p.win, scannedAt)) return { ok: false, status: 'expired', user, message: '만료된 QR입니다 (캡처·공유 의심)' }
    return checkIn(user, activity, { at: scannedAt, staff: staffName, via: 'QR' })
  })()
  writeLog(activityId, staffName, result, scannedAt < Date.now() - 5000 ? { delayed: true } : {})
  save()
  return result
}

// ---------- 담당자 대리 등록·대리 인증 (F1-4) ----------
export async function proxyRegister({ name, type, region }, staff = '현장 담당자') {
  if (REMOTE) return call('POST', '/api/proxy/users', { name, type, region, staff })
  const d = db()
  const user = { id: uid('u'), name: `${name.trim() || '이름 없음'} (가상)`, type, region: region || '-', secret: randSecret(), devices: [], mode: 'simple', font: 1, proxyBy: staff }
  d.users.push(user)
  save()
  return user
}
export async function proxyCheckIn(userId, activityId, staff = '현장 담당자') {
  if (REMOTE) return call('POST', '/api/proxy/checkin', { userId, activityId, staff })
  const user = getUser(userId); const activity = getActivity(activityId)
  if (!user || !activity) return { ok: false, status: 'invalid', message: '사용자 또는 활동이 없습니다' }
  const r = checkIn(user, activity, { staff, via: '대리', device: '담당자 폰' })
  writeLog(activityId, staff, r, { via: '대리' })
  save()
  return r
}

// ---------- 관리자 일괄 인증 (F5-7) ----------
// 현장 명단을 골라 한 번에 처리. 시작·종료 활동은 두 번 모두 기록한다.
export async function batchCheckIn(userIds, activityId, staff = '관리자 일괄') {
  if (REMOTE) return call('POST', '/api/batch', { userIds, activityId })
  const activity = getActivity(activityId)
  const out = userIds.map((id) => {
    const user = getUser(id)
    let r = checkIn(user, activity, { staff, via: '일괄', device: '관리자 PC' })
    if (r.ok && r.status === 'start') r = checkIn(user, activity, { staff, via: '일괄', device: '관리자 PC' })
    writeLog(activityId, staff, r, { via: '일괄' })
    return r
  })
  save()
  return out
}

// ---------- 사진 인증 (F2-P) ----------
// 참여자: 제출 즉시 끝 (확정). 서버가 뒤에서 AI 판정 → 관리자 검토함.
export async function submitPhoto({ userId, activityId, gesture, image, hash, shownAt, takenAt, limitSec }) {
  if (REMOTE) return call('POST', '/api/photos', { userId, activityId, gesture, image, hash, shownAt, takenAt, limitSec })
  const d = db()
  const photo = { id: uid('p'), userId, activityId, gesture, image, hash, shownAt, takenAt, submittedAt: Date.now(), limitSec, status: 'AI 판정 중' }
  d.photos.push(photo)
  // 실제로는 서버가 뒤에서 AI API를 호출하고, 참여자는 기다리지 않는다. 지금은 모의 판정을 바로 붙인다.
  attachMockAi(photo.id)
  return photo
}

function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 999
  let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n
}

// 모의 AI 판정: 실제 AI API는 아직 연결하지 않았다 (사용할 API는 결정 필요).
// 재사용 의심만은 실제로 계산한다: 같은 사용자의 지난 사진과 거의 같은 사진인지 비교.
function attachMockAi(photoId) {
  const d = db()
  const p = d.photos.find((x) => x.id === photoId)
  if (!p) return
  const prev = d.photos.filter((x) => x.userId === p.userId && x.id !== p.id)
  const minDist = Math.min(999, ...prev.map((x) => hamming(x.hash, p.hash)))
  const reuse = minDist <= 6
  const late = p.limitSec && (p.takenAt - p.shownAt) / 1000 > p.limitSec
  const level = reuse ? '의심' : '참고 필요'
  p.ai = {
    mock: true,
    items: [
      { label: '구명조끼 착용', value: 'AI API 연결 전 (모의)' },
      { label: '지시 동작 일치', value: 'AI API 연결 전 (모의)' },
      { label: '장소 느낌 (바다/실내)', value: 'AI API 연결 전 (모의)' },
      { label: 'AI 생성 의심', value: 'AI API 연결 전 (참고 표시만)' },
      { label: '지난 사진 재사용', value: reuse ? `의심 (지난 사진과 거의 같음)` : '해당 없음' },
    ],
    level,
    late,
  }
  p.status = '검토 대기'
  save()
}

export async function reviewPhoto(photoId, approve, reason = '') {
  if (REMOTE) return call('POST', `/api/photos/${photoId}/review`, { approve, reason })
  const d = db()
  const p = d.photos.find((x) => x.id === photoId)
  if (!p || p.status !== '검토 대기') return { ok: false }
  if (!approve) { p.status = '반려'; p.reason = reason || '관리자 반려'; save(); return { ok: true } }
  const c = credit(getUser(p.userId), getActivity(p.activityId), '사진 인증 (관리자 승인)')
  p.status = c.ok ? '승인' : '반려'
  p.reason = c.ok ? '' : c.message
  save()
  return c
}

// ---------- 관리자: 활동 등록, 적립 취소·환수 ----------
export async function addActivity(a) {
  if (REMOTE) return call('POST', '/api/activities', a)
  const d = db()
  d.activities.push({ id: uid('a'), perDay: 1, ...a })
  save()
}

export async function cancelEntry(entryId, memo = '관리자 취소·환수') {
  if (REMOTE) return (await call('POST', `/api/ledger/${entryId}/cancel`)).ok
  const d = db()
  const e = d.ledger.find((l) => l.id === entryId)
  if (!e || e.type !== '적립' || d.ledger.some((l) => l.refId === entryId)) return false
  d.ledger.push({ id: uid('l'), userId: e.userId, activityId: e.activityId, activityTitle: e.activityTitle, type: '취소', points: e.points, at: Date.now(), memo, refId: entryId })
  save()
  return true
}
export const isCancelled = (entryId) => db().ledger.some((l) => l.refId === entryId)

// ---------- 가입 (F1) ----------
export async function addUser({ name, type }) {
  if (REMOTE) { const r = await call('POST', '/api/users', { name, type }); keepSecret(r.id, r.secret); await pull(); return { id: r.id } }
  const d = db()
  const user = { id: uid('u'), name: `${name.trim() || '이름 없음'} (가상)`, type, region: '-', secret: randSecret(), devices: [], mode: 'simple', font: 1 }
  d.users.push(user)
  save()
  return user
}

// 로그인한 기기를 기록 (이상 적립: 한 기기 여러 계정 탐지에 씀)
// 로그인: 이 폰에 비밀 키를 받고(서버 모드), 로그인한 기기를 기록한다.
export async function loginUser(userId, device) {
  if (REMOTE) {
    const r = await fetch(apiUrl(`/api/users/${userId}/login`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device }) })
    if (!r.ok) return false
    const { secret } = await r.json(); keepSecret(userId, secret); remote.version = 0; await pull(); return true
  }
  noteDevice(userId, device); return true
}
export function noteDevice(userId, device) {
  const u = getUser(userId)
  if (!u || !device) return
  u.devices = u.devices || []
  if (!u.devices.includes(device)) { u.devices.push(device); save() }
}
export async function updateUser(userId, patch) {
  if (REMOTE) return call('PATCH', `/api/users/${userId}`, patch)
  const u = getUser(userId)
  if (!u) return
  Object.assign(u, patch)
  save()
}

// ---------- 적립 기준 설정 (F5-8) ----------
export async function updateSettings(patch) { if (REMOTE) return call('PUT', '/api/settings', patch); Object.assign(db().settings, patch); save() }

// ---------- 활동 신청 (O1 교육관리, O2 활동관리: 모의 데이터) ----------
export const applicationsOf = (userId) => db().applications.filter((a) => a.userId === userId)
export const applicantsOf = (activityId) => db().applications.filter((a) => a.activityId === activityId)
export const hasApplied = (userId, activityId) => db().applications.some((a) => a.userId === userId && a.activityId === activityId)
export async function toggleApply(userId, activityId) {
  if (REMOTE) return call('POST', '/api/applications/toggle', { userId, activityId })
  const d = db()
  const i = d.applications.findIndex((a) => a.userId === userId && a.activityId === activityId)
  if (i >= 0) d.applications.splice(i, 1)
  else d.applications.push({ id: uid('ap'), userId, activityId, at: Date.now() })
  save()
}
// 교육 진행 상태: 신청 → 출석(시작 스캔) → 수료(종료 스캔)
export function courseStatus(userId, activityId) {
  const sc = db().scans.filter((s) => s.userId === userId && s.activityId === activityId)
  if (sc.some((s) => s.kind === 'end' || s.kind === 'single')) return '수료'
  if (sc.some((s) => s.kind === 'start')) return '출석'
  if (hasApplied(userId, activityId)) return '신청'
  return ''
}

// ---------- 사용자별 인증기록 (F5-6) ----------
export const scansOf = (userId) => db().scans.filter((s) => s.userId === userId).sort((a, b) => b.at - a.at)

// ---------- 이상 적립 자동 분류 (F5-4) ----------
// 기준 수치는 결정 필요. 지금은 예시: "같은 기기 2계정 이상", "N분 안에 서로 다른 장소"
export function anomalies() {
  if (REMOTE) return db().anomalies || [] // 서버가 계산해서 내려준다
  const d = db()
  const out = []
  const byDevice = {}
  d.users.forEach((u) => (u.devices || []).forEach((dev) => { (byDevice[dev] ||= []).push(u) }))
  Object.entries(byDevice).forEach(([dev, us]) => {
    if (us.length > 1) out.push({ kind: '한 기기 여러 계정', who: us.map((u) => u.name).join(', '), userIds: us.map((u) => u.id), detail: `기기 ${dev}에서 ${us.length}개 계정이 로그인` })
  })
  const near = d.settings.nearMinutes * 60000
  d.users.forEach((u) => {
    const sc = d.scans.filter((s) => s.userId === u.id).sort((a, b) => a.at - b.at)
    for (let i = 1; i < sc.length; i++) {
      const a = sc[i - 1], b = sc[i]
      if (a.place && b.place && a.place !== b.place && b.at - a.at < near) {
        out.push({ kind: '짧은 시간에 여러 장소', who: u.name, userIds: [u.id], detail: `${Math.round((b.at - a.at) / 60000)}분 사이에 ${a.place} → ${b.place}`, at: b.at })
      }
    }
  })
  d.log.filter((l) => l.status === 'daylimit').forEach((l) => out.push({ kind: '하루 참여 제한 초과 시도', who: l.userName, userIds: [l.userId], detail: l.message, at: l.at }))
  d.log.filter((l) => l.status === 'expired').forEach((l) => out.push({ kind: '만료된 QR 사용 시도', who: l.userName, userIds: [l.userId], detail: '캡처·공유 의심', at: l.at }))
  return out
}
