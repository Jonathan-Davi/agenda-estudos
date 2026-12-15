import { execSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import type { AssistantDeps, AssistantReply } from './api/_lib/assistant'

/** Commit desta versão: a Vercel informa pela variável; no computador, pergunta ao git. */
function buildCommit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'local'
  }
}

/** Resposta falsa do assistente sem GEMINI_API_KEY: dá para testar a tela sem falar com o Gemini. */
const FAKE_REPLY: AssistantReply = {
  text: 'Resposta de exemplo (sem GEMINI_API_KEY no .env.local). Esta proposta é só para testar a tela.',
  proposals: [
    {
      kind: 'conteudo',
      summary: 'Trilha de exemplo com uma matéria, dois tópicos e dois cartões.',
      content: {
        tracks: [
          {
            name: 'Exemplo',
            type: 'concurso',
            subjects: [
              {
                name: 'Português',
                topics: ['Crase', 'Concordância verbal'],
                cards: [
                  { front: 'Usa-se crase antes de palavra masculina?', back: 'Em regra, não.', topic: 'Crase' },
                  {
                    front: 'Com sujeito posposto, o verbo concorda com quem?',
                    back: 'Com o sujeito, mesmo depois do verbo.',
                    topic: 'Concordância verbal',
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  ],
}

/** Token do emulador do Auth: não tem assinatura; só lê o `sub`. Nunca usado fora do modo emulador. */
function emulatorUid(token: string): string {
  const payload: unknown = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'))
  const sub = typeof payload === 'object' && payload !== null ? (payload as { sub?: unknown }).sub : undefined
  if (typeof sub !== 'string' || !sub) throw new Error('token sem sub')
  return sub
}

/**
 * Só no `vite` de desenvolvimento (apply: 'serve'): atende POST /api/assistente como a função da Vercel,
 * carregando api/_lib/ pelo próprio Vite. Não entra no build. Nunca registra tokens nem chaves.
 */
function devAssistantApi(): Plugin {
  let env: Record<string, string> = {}
  return {
    name: 'dev-assistente',
    apply: 'serve',
    configResolved(config) {
      env = loadEnv(config.mode, config.envDir || config.root, '')
    },
    configureServer(server) {
      server.middlewares.use('/api/assistente', async (req, res) => {
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
          const request = new Request(`http://localhost${req.originalUrl ?? '/api/assistente'}`, {
            method: req.method,
            headers,
            body: hasBody ? Buffer.concat(chunks) : undefined,
          })

          const { handleAssistant } = (await server.ssrLoadModule('/api/_lib/assistant.ts')) as typeof import('./api/_lib/assistant')
          const projectId = env.VITE_FIREBASE_PROJECT_ID ?? ''
          const apiKey = env.GEMINI_API_KEY
          const model = env.GEMINI_MODEL || 'gemini-flash-latest'
          const deps: AssistantDeps = {
            verify: async (token) => {
              if (env.VITE_FIREBASE_EMULATOR === 'true') return emulatorUid(token)
              const { verifyIdToken } = (await server.ssrLoadModule('/api/_lib/verifyToken.ts')) as typeof import('./api/_lib/verifyToken')
              return verifyIdToken(token, projectId)
            },
            callGemini: async (input) => {
              if (!apiKey) return FAKE_REPLY
              const { callGemini } = (await server.ssrLoadModule('/api/_lib/gemini.ts')) as typeof import('./api/_lib/gemini')
              return callGemini(input, { apiKey, model, fetch })
            },
          }

          const response = await handleAssistant(request, deps)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'ai_failed' }))
        }
      })
    },
  }
}

export default defineConfig({
  define: {
    __APP_BUILD__: JSON.stringify({ date: new Date().toISOString(), commit: buildCommit() }),
  },
  plugins: [
    devAssistantApi(),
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
