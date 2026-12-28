// 개인 QR (확정): 서버에서 받지 않고 휴대폰 안에서 "비밀 키 + 현재 시각"으로 만든다.
// 같은 비밀 키를 서버도 알고 있어서, 담당자가 스캔하면 서버가 같은 계산으로 맞는지 확인한다.
//
// 시간 구간(STEP) 60초마다 코드가 바뀐다. 구간이 바뀐 뒤 30초(GRACE)까지는 직전 코드도 받아 준다.
// → 한 코드의 유효시간은 최대 90초. 화면에는 항상 최신 코드가 떠 있으므로
//   실제로 스캔되는 코드는 60~90초 안에서 만료된다. (OT 강의: QR 유효시간 60~90초)

export const STEP_SEC = 60
export const GRACE_SEC = 30
const PREFIX = 'HM1'

const enc = new TextEncoder()

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return new Uint8Array(sig)
}

export function windowOf(ms = Date.now()) {
  return Math.floor(ms / 1000 / STEP_SEC)
}

// 8자리 숫자 코드
export async function codeFor(secret, userId, win) {
  const sig = await hmac(secret, `${userId}:${win}`)
  const n = ((sig[0] & 0x7f) << 24) | (sig[1] << 16) | (sig[2] << 8) | sig[3]
  return String(n % 100000000).padStart(8, '0')
}

export async function makeQrText(user, ms = Date.now()) {
  const win = windowOf(ms)
  const code = await codeFor(user.secret, user.id, win)
  return `${PREFIX}|${user.id}|${win}|${code}`
}

export function parseQrText(text) {
  const parts = String(text || '').trim().split('|')
  if (parts.length !== 4 || parts[0] !== PREFIX) return null
  const win = Number(parts[2])
  if (!Number.isInteger(win)) return null
  return { userId: parts[1], win, code: parts[3] }
}

// 시간 조건만 검사 (코드가 맞는지는 서버 쪽 verify에서)
export function isFresh(win, ms = Date.now()) {
  const now = windowOf(ms)
  if (win === now) return true
  const secIntoWindow = (ms / 1000) % STEP_SEC
  return win === now - 1 && secIntoWindow < GRACE_SEC
}

// 화면 표시용: 지금 코드가 다음 교체까지 몇 초 남았는지
export function secondsToNextChange(ms = Date.now()) {
  return Math.ceil(STEP_SEC - ((ms / 1000) % STEP_SEC))
}
