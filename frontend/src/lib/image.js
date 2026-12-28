// 비디오 화면에서 사진 한 장을 떠서 작은 JPEG로 만든다 (모의 서버에 저장하기 위해 작게).
export function grabFrame(video, maxW = 360) {
  const scale = Math.min(1, maxW / video.videoWidth)
  const w = Math.round(video.videoWidth * scale)
  const h = Math.round(video.videoHeight * scale)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  c.getContext('2d').drawImage(video, 0, 0, w, h)
  return { dataUrl: c.toDataURL('image/jpeg', 0.7), hash: averageHash(c) }
}

// 지난 사진 재사용을 잡기 위한 간단한 지문 (8x8 평균 해시)
export function averageHash(srcCanvas) {
  const c = document.createElement('canvas')
  c.width = 8; c.height = 8
  const ctx = c.getContext('2d')
  ctx.drawImage(srcCanvas, 0, 0, 8, 8)
  const { data } = ctx.getImageData(0, 0, 8, 8)
  const g = []
  for (let i = 0; i < data.length; i += 4) g.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
  const avg = g.reduce((a, b) => a + b, 0) / g.length
  return g.map((v) => (v > avg ? '1' : '0')).join('')
}
