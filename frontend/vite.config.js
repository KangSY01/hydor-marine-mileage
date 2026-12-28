import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' 로 두면 어느 주소(하위 경로 포함)에 올려도 동작합니다.
export default defineConfig({
  base: './',
  plugins: [react()],
})
