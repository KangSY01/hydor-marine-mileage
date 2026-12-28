import { useEffect, useRef, useState } from 'react'

// 앱 안 카메라. 갤러리에서 고르는 기능은 일부러 넣지 않는다 (확정: 앱 카메라 전용).
export default function Camera({ facing = 'environment', onFrame, onVideo, children }) {
  const videoRef = useRef(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let stream, raf, stopped = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
        if (stopped) return
        const v = videoRef.current
        v.srcObject = stream
        await v.play()
        onVideo && onVideo(v)
        if (onFrame) {
          const loop = () => { if (stopped) return; onFrame(v); raf = requestAnimationFrame(loop) }
          loop()
        }
      } catch (e) {
        setErr('카메라를 열 수 없습니다. 카메라 권한을 허용했는지 확인하세요.')
      }
    })()
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream && stream.getTracks().forEach((t) => t.stop())
    }
  }, [facing])

  return (
    <div className="camera">
      {err ? <div className="camera-err">{err}</div> : <video ref={videoRef} playsInline muted />}
      {children}
    </div>
  )
}
