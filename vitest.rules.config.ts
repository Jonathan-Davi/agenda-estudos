import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Testes das regras: rodam contra o emulador (npm run test:rules), sem fake-indexeddb.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
  },
})
