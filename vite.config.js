import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    // basicSsl only for local dev — not needed (or wanted) in the prod build
    ...(command === 'serve' ? [basicSsl()] : []),
  ],
  server: { host: true },
}))
