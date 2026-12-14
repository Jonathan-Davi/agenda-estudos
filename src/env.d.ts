/** Data e commit da versão, gravados no build (vite.config.ts). */
declare const __APP_BUILD__: { date: string; commit: string }

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  readonly VITE_FIREBASE_EMULATOR?: string
}
