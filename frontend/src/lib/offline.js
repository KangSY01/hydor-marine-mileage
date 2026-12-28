// 오프라인 임시 저장 (F2-7, 필수). 통신이 끊기면 담당자 폰은 스캔 기록을, 참여자 폰은 사진을
// 기기 안에 저장했다가 다시 연결되면 보낸다. 시연에서는 상단의 "통신 끊김" 버튼으로 흉내 낸다.
import { useEffect, useReducer } from 'react'
import { submitPhoto, verifyScan } from './mockServer.js'

const OFF_KEY = 'hm-offline'
const Q_KEY = 'hm-queue'
const EVT = 'hm-offline-change'

const read = () => { try { return JSON.parse(localStorage.getItem(Q_KEY)) || [] } catch { return [] } }
const write = (q) => { localStorage.setItem(Q_KEY, JSON.stringify(q)); window.dispatchEvent(new Event(EVT)) }

export const isOffline = () => localStorage.getItem(OFF_KEY) === '1'
export const queued = (kind) => read().filter((x) => !kind || x.kind === kind)

export function enqueue(kind, payload) {
  const q = read(); q.push({ kind, payload, at: Date.now() }); write(q)
  return q.filter((x) => x.kind === kind).length
}

// 다시 연결되면 저장된 순서대로 보낸다. 스캔은 "찍은 시각" 기준으로 유효시간을 확인한다.
export async function flush() {
  const q = read()
  write([])
  for (const item of q) {
    if (item.kind === 'scan') await verifyScan(item.payload.text, item.payload.activityId, item.payload.staff, item.at)
    if (item.kind === 'photo') await submitPhoto(item.payload)
  }
  return q.length
}

export async function setOffline(on) {
  localStorage.setItem(OFF_KEY, on ? '1' : '0')
  window.dispatchEvent(new Event(EVT))
  if (!on) await flush()
}

export function useOffline() {
  const [, force] = useReducer((x) => x + 1, 0)
  useEffect(() => {
    const on = () => force()
    const onStorage = (e) => { if (e.key === OFF_KEY || e.key === Q_KEY) force() }
    window.addEventListener(EVT, on); window.addEventListener('storage', onStorage)
    return () => { window.removeEventListener(EVT, on); window.removeEventListener('storage', onStorage) }
  }, [])
  return { offline: isOffline(), count: queued().length, scans: queued('scan').length, photos: queued('photo').length }
}
