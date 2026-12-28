import { useEffect, useReducer } from 'react'
import { subscribe, reload } from './mockServer.js'

// 모의 서버 데이터가 바뀌면(다른 탭 포함) 화면을 다시 그린다.
export function useDb() {
  const [, force] = useReducer((x) => x + 1, 0)
  useEffect(() => {
    const off = subscribe(force)
    const onStorage = (e) => { if (e.key && e.key.startsWith('hm-beta-db')) reload() }
    window.addEventListener('storage', onStorage)
    return () => { off(); window.removeEventListener('storage', onStorage) }
  }, [])
}

export function useNow(intervalMs = 1000) {
  const [, force] = useReducer((x) => x + 1, 0)
  useEffect(() => { const t = setInterval(force, intervalMs); return () => clearInterval(t) }, [intervalMs])
  return Date.now()
}
