import { execSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Commit desta versão: a Vercel informa pela variável; no computador, pergunta ao git. */
function buildCommit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'local'
  }
}

export default defineConfig({
  define: {
    __APP_BUILD__: JSON.stringify({ date: new Date().toISOString(), commit: buildCommit() }),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      pwaAssets: { config: true },
      manifest: {
        name: 'Agenda de Estudos',
        short_name: 'Estudos',
        description: 'Organize seus estudos de faculdade e concurso',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#08090C',
        theme_color: '#08090C',
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // Os subconjuntos de fonte para outros alfabetos nunca são baixados em pt-BR; não vale a pena guardá-los offline.
        globIgnores: ['**/*{cyrillic,greek,vietnamese}*.woff2'],
        // Abre o app ao tocar numa notificação (lembretes e timer).
        importScripts: ['sw-notifications.js'],
        // A função da Vercel nunca pode virar a página do app.
        navigateFallbackDenylist: [/^\/api\//],
      },
      devOptions: { enabled: true },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
