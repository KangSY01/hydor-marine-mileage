import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// base: './' 로 두면 어느 주소(하위 경로 포함)에 올려도 동작합니다.
// 서버 모드(`npm run dev:server`):
//  - /api 요청을 Spring Boot 서버(localhost:8080)로 넘깁니다 → 휴대폰은 이 개발 서버 주소 하나만 열면 됩니다.
//  - 같은 와이파이의 휴대폰에서 열 수 있게 외부 접속을 허용하고(host),
//  - 휴대폰 카메라는 https에서만 켜지므로 임시 인증서로 https를 씁니다 (첫 접속 때 경고가 뜨면 "계속").
export default defineConfig(({ mode }) => {
  const server = mode === 'server'
  return {
    base: './',
    plugins: server ? [react(), basicSsl()] : [react()],
    server: server
      ? { host: true, proxy: { '/api': { target: process.env.API_TARGET || 'http://localhost:8080', changeOrigin: true } } }
      : {},
  }
})
