# Login e dados na nuvem (Firebase) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o banco local (Dexie) por Firebase Auth + Firestore com cache offline, com login por e-mail e senha, dados separados por usuário e migração dos dados que já estão nos aparelhos.

**Architecture:** Os repositórios (`src/db/repos/*`) e ganchos (`src/db/hooks.ts`) deixam de falar com o Dexie e passam a usar uma interface pequena, `DataStore`, com duas implementações: Firestore (produção, escopo `users/{uid}`) e memória (testes). As telas não mudam. Um `AuthGate` em volta do router decide entre carregamento, login, migração e o app. O Dexie fica só para ler os dados antigos na migração.

**Tech Stack:** React 19, TypeScript, Vite 8, vite-plugin-pwa, Zustand, Vitest; novos: `firebase` (app/auth/firestore), `firebase-tools` e `@firebase/rules-unit-testing` (dev), Java 21 (emulador).

**Spec:** `docs/superpowers/specs/2026-12-14-login-e-nuvem-design.md`

## Global Constraints

- Plano gratuito (Spark): só Auth + Firestore; nada de Cloud Functions.
- Configuração em `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (`.env.local`, já ignorado pelo git via `*.local`; e Environment Variables na Vercel).
- Firestore: `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), ignoreUndefinedProperties: true })`.
- Dados em `users/{uid}/{tabela}/{id}`, tabelas exatamente as de `BACKUP_TABLES` (`src/db/backup.ts`), id do documento = campo `id`. Configurações em `users/{uid}` campo `settings.timer`.
- Regras: só `request.auth.uid == uid` lê/grava `users/{uid}` e `users/{uid}/**`; o resto é negado.
- Gravações nunca esperam a confirmação do servidor (offline a promessa não resolve); sem transações do Firestore; lotes de no máximo 500 operações.
- Lembretes e estado do timer em andamento continuam no localStorage. Tempos do Pomodoro vão para a nuvem.
- Textos da interface em português, no estilo "Noite de estudo" (tokens de `src/index.css`), usando `Field`, `buttonClass`, `PageLoading` existentes.
- Nenhum dado existente pode se perder: o Dexie só é apagado depois de `waitForPendingWrites` resolver.
- Commits com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push só com aprovação do dono.

## Review Focus

- **Sem internet no meio do uso**: criar/editar/apagar offline aparece na hora e sobe ao reconectar; nenhuma tela fica esperando. → teste de contrato "write não espera o servidor" (Task 2) + verificação offline (Task 9).
- **Apagar campo opcional** (ex.: `topicId` de cartões ao apagar o tópico): o campo some de verdade, não fica com valor antigo. → `REMOVE` no contrato (Tasks 1–2) e teste de `deleteTopic` (Task 3).
- **Matéria com mais de 500 itens apagada em cascata**: tudo apagado, em vários lotes. → teste de lotes (Task 1/2) e de `deleteSubject` com 600 sessões (Task 3).
- **Outra pessoa entra no mesmo aparelho**: não vê dados da anterior nem recebe a oferta de migrar os dados antigos dela. → testes de `migrationState` (Task 7) e de saída da conta (Task 6).
- **Erro de login com mensagem do Firebase em inglês** (senha errada, e-mail já usado, sem internet): mensagem em português. → teste de `authErrorMessage` (Task 5).

---

## Task 0: Projeto no Firebase (feito pelo dono, com instruções)

Não tem código. O executor mostra estes passos ao dono e espera os valores.

- [ ] **Passo 1:** Em https://console.firebase.google.com → **Adicionar projeto** → nome `agenda-estudos` → desligar Google Analytics → Criar.
- [ ] **Passo 2:** **Authentication** → Começar → **E-mail/senha** → Ativar (só a primeira opção) → Salvar.
- [ ] **Passo 3:** **Firestore Database** → Criar banco → local `southamerica-east1 (São Paulo)` → modo de produção.
- [ ] **Passo 4:** Configurações do projeto (engrenagem) → Seus apps → ícone **Web** `</>` → apelido `agenda-web` → sem Hosting → Registrar. Copiar `apiKey`, `authDomain`, `projectId`, `appId` e colar no chat (não são segredo).
- [ ] **Passo 5:** O dono roda no terminal da pasta do projeto, depois que a Task 1 instalar o CLI: `npx firebase login` (abre o navegador).
- [ ] **Passo 6 (no fim, Task 9):** Vercel → projeto → Settings → Environment Variables → as 4 `VITE_FIREBASE_*` em Production e Preview.

## Task 1: `DataStore` em memória e regras de segurança

**Files:**
- Create: `src/db/store/types.ts`, `src/db/store/memoryStore.ts`, `src/db/store/index.ts`, `src/db/store/contract.ts`, `src/db/store/memoryStore.test.ts`
- Create: `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `vitest.rules.config.ts`, `tests/rules/firestore.rules.test.ts`
- Modify: `package.json` (deps `firebase`; dev `firebase-tools`, `@firebase/rules-unit-testing`; script `"test:rules": "firebase emulators:exec --only firestore \"vitest run --config vitest.rules.config.ts\""`), `vitest.config.ts` (`exclude` `tests/rules/**`)

**Interfaces:**
- Produces (`src/db/store/types.ts`):
  ```ts
  export type TableName = (typeof BACKUP_TABLES)[number]   // importar de '@/db/backup'
  export type FilterOp = '==' | '<' | '<=' | '>' | '>=' | 'in'
  export type Filter = readonly [field: string, op: FilterOp, value: unknown]
  export const REMOVE: unique symbol            // em update(): apaga o campo
  export type WriteOp =
    | { type: 'set'; table: TableName; value: { id: string } & Record<string, unknown> }
    | { type: 'update'; table: TableName; id: string; changes: Record<string, unknown> }
    | { type: 'delete'; table: TableName; id: string }
  export interface DataStore {
    get<T>(table: TableName, id: string): Promise<T | undefined>
    list<T>(table: TableName, filters?: Filter[]): Promise<T[]>
    watch<T>(table: TableName, filters: Filter[], onChange: (rows: T[]) => void): () => void
    /** Aplica na hora (cache local) e devolve sem esperar o servidor. Divide em lotes de 500. */
    write(ops: WriteOp[]): void
    getSettings(): Promise<UserSettings>
    watchSettings(onChange: (s: UserSettings) => void): () => void
    saveSettings(changes: Partial<UserSettings>): void
  }
  export interface UserSettings { timer?: TimerSettings }   // TimerSettings de '@/features/timer/timerMachine'
  ```
- Produces (`src/db/store/index.ts`): `setStore(s: DataStore | null): void`, `store(): DataStore` (lança `Error('Sem usuário logado')` se nulo).
- Produces: `createMemoryStore(): DataStore & { writesFlushed: number }` (conta lotes, para testar a divisão).
- Produces (`contract.ts`): `runStoreContract(name: string, make: () => Promise<DataStore> | DataStore)` — suíte compartilhada com Task 2.

- [ ] **Passo 1: Escrever a suíte de contrato e o teste da memória**

`memoryStore.test.ts` chama `runStoreContract('memória', createMemoryStore)`. A suíte cobre:
```ts
it('set/get/list devolvem o objeto, sem campos undefined')       // set { id:'a', x:1, y:undefined } → get = { id:'a', x:1 }
it('update mescla e REMOVE apaga o campo')                        // update a {x:2, y:REMOVE} → { id:'a', x:2 }
it('delete remove')
it('filtros ==, <=, >=, in combinados')                          // list sessions [['subjectId','==','s1'],['startedAt','>=','2026-12-01']]
it('watch recebe o estado inicial e cada mudança, e para ao cancelar')
it('write devolve undefined na hora')                             // expect(store.write([...])).toBeUndefined()
it('settings: saveSettings mescla e watchSettings notifica')
```
E, só no teste da memória: `write` com 1.200 operações → `writesFlushed === 3`.

- [ ] **Passo 2:** `npx vitest run src/db/store` → FAIL (`createMemoryStore` não existe).
- [ ] **Passo 3:** Implementar `memoryStore.ts` (Map por tabela; `watch` notifica de forma síncrona após cada `write`) e `index.ts`.
- [ ] **Passo 4:** `npx vitest run src/db/store` → PASS.
- [ ] **Passo 5: Regras de segurança.** Instalar Java 21 (`winget install Microsoft.OpenJDK.21`, conferir `java -version` = 21). `firestore.rules` com a regra das Global Constraints. `.firebaserc` com o `projectId` da Task 0. Teste em `tests/rules/firestore.rules.test.ts` com `initializeTestEnvironment`:
```ts
it('dono lê e grava users/{uid}/subjects/x')            // assertSucceeds
it('outro usuário não lê nem grava users/{uid}/...')    // assertFails
it('sem login não lê nada')                              // assertFails
it('nada fora de users/ é permitido')                    // assertFails em /qualquer/doc
```
- [ ] **Passo 6:** `npm run test:rules` → 4 PASS. `npx vitest run` → suíte atual continua passando.
- [ ] **Passo 7:** Publicar regras: `npx firebase deploy --only firestore:rules` (depois do `firebase login` do dono) → "Deploy complete".
- [ ] **Passo 8:** Commit "DataStore em memória e regras de segurança do Firestore".

## Task 2: `DataStore` no Firestore

**Files:**
- Create: `src/lib/firebase.ts`, `src/db/store/firestoreStore.ts`, `tests/rules/firestoreStore.test.ts`
- Modify: `.env.example` (as 4 variáveis, vazias), `src/env.d.ts` (tipos das `VITE_FIREBASE_*`), `src/app/ErrorBanner.tsx` (também ouve o evento `store-error`)

**Interfaces:**
- Consumes: `DataStore`, `REMOVE`, `runStoreContract` (Task 1).
- Produces (`src/lib/firebase.ts`): `firebaseApp`, `auth` (`getAuth`), `getDb(): Firestore` (inicializa uma vez com as opções das Global Constraints), `resetDb(): Promise<void>` (`terminate` + `clearIndexedDbPersistence`; próxima chamada de `getDb` cria de novo).
- Produces: `createFirestoreStore(db: Firestore, uid: string): DataStore`.

- [ ] **Passo 1:** `tests/rules/firestoreStore.test.ts` roda `runStoreContract('firestore', …)` com um `Firestore` do emulador (`testEnv.authenticatedContext('u1').firestore()` convertido, ou `connectFirestoreEmulator`) e uid `u1`.
- [ ] **Passo 2:** `npm run test:rules` → FAIL (`createFirestoreStore` não existe).
- [ ] **Passo 3:** Implementar. `write`: `writeBatch` por fatia de 500, `batch.commit().catch(reportWriteError)` sem `await`; `REMOVE` → `deleteField()`; `set` com o objeto inteiro. `list`: `getDocs(query(collection(db,'users',uid,table), ...where))`. `watch`: `onSnapshot` com `includeMetadataChanges: false`. Settings em `doc(db,'users',uid)` com `setDoc(..., { merge: true })`. `reportWriteError(e)` loga e dispara `window.dispatchEvent(new CustomEvent('store-error', { detail: e }))` (o `ErrorBanner` existente pode ouvir).
- [ ] **Passo 4:** `npm run test:rules` → contrato PASS também no Firestore.
- [ ] **Passo 5:** Commit "DataStore no Firestore".

## Task 3: Repositórios sobre o `DataStore` (trilhas, matérias, tópicos, revisões, cartões)

**Files:**
- Modify: `src/db/repos/tracks.ts`, `subjects.ts`, `topics.ts`, `reviews.ts`, `flashcards.ts`
- Modify: `src/db/repos.test.ts`, `src/db/reviews.test.ts`, `src/db/flashcards.test.ts` (usar `beforeEach(() => setStore(createMemoryStore()))` em vez do Dexie)
- Create: `src/test/setup.ts` (faz o `setStore(createMemoryStore())` padrão) e apontar `vitest.config.ts` `setupFiles` para ele (mantendo `fake-indexeddb/auto` até a Task 7)

**Interfaces:**
- Consumes: `store()`, `REMOVE`, `WriteOp` (Task 1).
- Produces: as mesmas assinaturas exportadas hoje (ver `src/db/repos/index.ts`), com uma mudança: funções que gravam passam a devolver `void` ou o id criado **sem** `Promise` de confirmação do servidor — `createX(...)` continua `Promise<string>` para não quebrar chamadores, resolvendo logo após `write`. `deleteSubjectsCascade(subjectIds: string[]): Promise<WriteOp[]>` passa a **montar** as operações (lendo do cache) em vez de executar, para `deleteTrack`/`deleteSubject` juntarem tudo num `write`.

- [ ] **Passo 1:** Trocar o setup dos três arquivos de teste e rodar `npx vitest run src/db` → FAIL (repos ainda usam Dexie).
- [ ] **Passo 2:** Acrescentar a `repos.test.ts`:
```ts
it('deleteTopic tira o topicId dos cartões sem apagá-los')   // card.topicId === undefined e 'topicId' in card === false
it('deleteSubject apaga 600 sessões da matéria')             // list('sessions') vazio; outra matéria intacta
```
- [ ] **Passo 3:** Reescrever os cinco repositórios: cada operação lê o que precisa com `store().list/get` e grava com um único `store().write(ops)`. `importSyllabus`/`setTopicStatus`/`rateFlashcard`/`backfillReviews` idem.
- [ ] **Passo 4:** `npx vitest run src/db` → PASS (todos os testes antigos + os 2 novos).
- [ ] **Passo 5:** Commit "Repositórios de trilhas, matérias, tópicos, revisões e cartões sobre o DataStore".

## Task 4: Demais repositórios, backup, exemplo e importação

**Files:**
- Modify: `src/db/repos/planning.ts`, `progress.ts`, `src/db/seed.ts`, `src/db/backup.ts`, `src/features/import/importContent.ts`
- Modify: `src/db/backup.test.ts`, `src/features/import/import.test.ts` (setup com memória)

**Interfaces:**
- Consumes: `store()` (Task 1); repos da Task 3.
- Produces: `exportBackup(): Promise<Backup>`, `restoreBackup(b: Backup): Promise<void>`, `clearAllData(): Promise<void>`, `seedExampleData(): Promise<void>`, `importContent(content, { dryRun? }): Promise<ImportSummary>` — mesmas assinaturas. Novo: `backupOps(b: Backup, { replace: boolean }): Promise<WriteOp[]>` em `backup.ts` (usado aqui e na migração, Task 7).

- [ ] **Passo 1:** Trocar o setup dos testes → FAIL.
- [ ] **Passo 2:** Implementar. `restoreBackup` e `clearAllData` listam as 9 tabelas e geram `delete` + `set`; `importContent` com `dryRun` só lê e não chama `write`.
- [ ] **Passo 3:** `npx vitest run` → tudo PASS.
- [ ] **Passo 4:** Commit "Backup, dados de exemplo, importação e planejamento sobre o DataStore".

## Task 5: Ganchos reativos

**Files:**
- Create: `src/db/useWatch.ts`, `src/db/derive.ts`, `src/db/derive.test.ts`
- Modify: `src/db/hooks.ts`; `src/stores/timerStore.ts` (salvar sessão via repo, já usa `saveSession`)

**Interfaces:**
- Consumes: `store().watch` (Task 1).
- Produces: `useWatch<T>(table: TableName, filters: Filter[] | null, deps: unknown[]): T[] | undefined` (`null` = não consultar, devolve `[]`; `undefined` enquanto carrega). Os 20 ganchos de `hooks.ts` mantêm nome, parâmetros e tipo de retorno.
- Produces (`derive.ts`, funções puras usadas pelos ganchos compostos): `topicCounts(topics)`, `dueReviews(reviews, topics, todayISO)`, `nextReviews(reviews, topicIds)`, `dueFlashcards(cards, todayISO, subjectId?)`, `sortBlocks(blocks)`.

- [ ] **Passo 1:** `derive.test.ts` com os casos que hoje estão implícitos nos ganchos: contagem por matéria/status; revisões vencidas excluem `doneAt` e tópicos apagados; cartões vencidos filtram por matéria; blocos ordenados por `start`.
- [ ] **Passo 2:** `npx vitest run src/db/derive.test.ts` → FAIL; implementar `derive.ts` → PASS.
- [ ] **Passo 3:** Reescrever `hooks.ts` com `useWatch` + `useMemo(derive…)`. Só filtros de um campo no Firestore (`==`, faixa ou `in` com até 30 ids; acima disso, filtrar no cliente); ordenação sempre no cliente — assim não há índice composto.
- [ ] **Passo 4:** `npm run build` → sem erros de tipo. `npx vitest run` → PASS.
- [ ] **Passo 5:** Commit "Ganchos reativos sobre o DataStore".

## Task 6: Login, portão de autenticação e conta

**Files:**
- Create: `src/features/account/authErrors.ts`, `authErrors.test.ts`, `AuthGate.tsx`, `LoginPage.tsx`, `AccountSection.tsx`, `session.ts`
- Modify: `src/main.tsx` (renderiza `<AuthGate><RouterProvider/></AuthGate>`; tira `backfillReviews` daqui), `src/features/settings/SettingsPage.tsx` (inclui `AccountSection` no topo)

**Interfaces:**
- Consumes: `auth`, `getDb`, `resetDb` (Task 2); `createFirestoreStore`, `setStore` (Tasks 1–2); `backfillReviews` (Task 3).
- Produces: `authErrorMessage(code: string): string`; `signOutAndClear(): Promise<'ok' | 'pending-writes'>` e `forceSignOut(): Promise<void>` em `session.ts`; `AuthGate` expõe o usuário via `useCurrentUser(): User` (contexto).

- [ ] **Passo 1:** `authErrors.test.ts`:
```ts
expect(authErrorMessage('auth/invalid-credential')).toBe('E-mail ou senha incorretos.')
expect(authErrorMessage('auth/email-already-in-use')).toBe('Já existe uma conta com este e-mail. Entre ou recupere a senha.')
expect(authErrorMessage('auth/weak-password')).toBe('A senha precisa de pelo menos 6 caracteres.')
expect(authErrorMessage('auth/network-request-failed')).toBe('Sem internet. O primeiro acesso neste aparelho precisa de conexão.')
expect(authErrorMessage('auth/too-many-requests')).toBe('Muitas tentativas. Espere alguns minutos e tente de novo.')
expect(authErrorMessage('qualquer-outro')).toBe('Não foi possível entrar. Tente de novo.')
```
- [ ] **Passo 2:** FAIL → implementar → PASS.
- [ ] **Passo 3:** `AuthGate`: `onAuthStateChanged`; enquanto não sabe → tela com `AppIcon` e "Carregando…"; sem usuário → `LoginPage`; com usuário → `setStore(createFirestoreStore(getDb(), user.uid))`, roda `backfillReviews()` uma vez e renderiza os filhos (a Task 7 insere a migração aqui).
- [ ] **Passo 4:** `LoginPage` com três modos ("Entrar", "Criar conta", "Esqueci a senha"): `signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, `sendPasswordResetEmail` (mensagem "Enviamos um link para redefinir a senha."). Erros via `authErrorMessage`. Ícone do app no topo.
- [ ] **Passo 5:** `session.ts`: `signOutAndClear` → se `navigator.onLine`, espera `waitForPendingWrites(getDb())` por até 5 s; se não resolver (ou offline), devolve `'pending-writes'` sem sair. `forceSignOut` → `signOut(auth)`, `useTimerStore.getState().reset()`, `setStore(null)`, `await resetDb()`, `location.assign('/')`. `AccountSection` mostra o e-mail e **Sair**; em `'pending-writes'` pergunta "Há alterações que ainda não foram para a nuvem e serão perdidas. Sair mesmo assim?" e chama `forceSignOut` se confirmar.
- [ ] **Passo 6:** `npm run build` → OK. `npx vitest run` → PASS.
- [ ] **Passo 7:** Commit "Login por e-mail e senha e saída da conta".

## Task 7: Migração dos dados do aparelho

**Files:**
- Create: `src/db/legacy/dexie.ts` (move `src/db/schema.ts`; exporta `legacyDb` e `readLegacyBackup(): Promise<Backup | null>` — `null` se o banco não existir ou estiver vazio, sem criá-lo: checar com `Dexie.exists('agenda-estudos')`), `src/features/account/migration.ts`, `migration.test.ts`, `MigrationGate.tsx`
- Modify: `src/features/account/AuthGate.tsx` (envolve os filhos com `MigrationGate`); `src/db/schema.ts` removido (só `newId` sobra → mover para `src/db/ids.ts` e atualizar imports)

**Interfaces:**
- Consumes: `backupOps`, `backupCounts`, `exportBackup` formato (Task 4); `store()`; `getDb`.
- Produces (`migration.ts`):
  ```ts
  type MigrationRecord = { status: 'migrated'; uid: string } | { status: 'discarded' }
  export const MIGRATION_KEY = 'agenda-estudos:migracao'
  export function migrationRecord(): MigrationRecord | null
  export function shouldOfferMigration(rec: MigrationRecord | null, legacy: Backup | null, accountEmpty: boolean): 'offer' | 'account-has-data' | 'none'
  export async function migrateToAccount(legacy: Backup, uid: string, confirmServer: () => Promise<void>): Promise<void>
  export async function discardLegacy(): Promise<void>
  ```

- [ ] **Passo 1:** `migration.test.ts`:
```ts
shouldOfferMigration(null, backupCom3Materias, true)                         // 'offer'
shouldOfferMigration(null, backupCom3Materias, false)                        // 'account-has-data'
shouldOfferMigration({status:'migrated',uid:'u1'}, backupCom3Materias, true) // 'none' (outra conta no mesmo aparelho não recebe)
shouldOfferMigration({status:'discarded'}, backupCom3Materias, true)        // 'none'
shouldOfferMigration(null, null, true)                                       // 'none'
// migrateToAccount: grava tudo no store, grava MIGRATION_KEY com uid, chama confirmServer antes de apagar o Dexie;
// se confirmServer rejeitar, o Dexie continua e MIGRATION_KEY não é gravado.
```
- [ ] **Passo 2:** FAIL → implementar (`migrateToAccount` = `store().write(await backupOps(legacy, { replace: false }))` + `saveSettings({ migratedFromDeviceAt })`, `await confirmServer()`, grava a chave, `Dexie.delete('agenda-estudos')`) → PASS. Na produção, `confirmServer = () => waitForPendingWrites(getDb())`.
- [ ] **Passo 3:** `MigrationGate`: lê `migrationRecord()`, `readLegacyBackup()` e se a conta está vazia (`list('tracks')` e `list('subjects')` vazios). `'offer'` → tela "Encontramos dados neste aparelho" com `backupCounts`, botões **Enviar para a minha conta** (mostra "Enviando… mantenha o app aberto com internet" até `confirmServer`) e **Baixar uma cópia antes** (reusa o download do `BackupSection`). `'account-has-data'` → aviso com **Baixar os dados antigos** e **Descartar** (`discardLegacy`, que grava `discarded` e apaga o Dexie depois de confirmar). `'none'` → filhos.
- [ ] **Passo 4:** `npx vitest run` → PASS; `npm run build` → OK.
- [ ] **Passo 5:** Commit "Migração dos dados do aparelho para a conta".

## Task 8: Tempos do Pomodoro na nuvem

**Files:**
- Modify: `src/stores/timerStore.ts`, `src/features/account/AuthGate.tsx`
- Test: `src/stores/timerStore.test.ts` (criar se não existir)

**Interfaces:**
- Consumes: `store().getSettings/watchSettings/saveSettings` (Task 1).
- Produces: `setSettings(patch)` grava local e chama `store().saveSettings({ timer })` quando há usuário; `applyRemoteSettings(s: TimerSettings)` atualiza só `settings`, sem regravar.

- [ ] **Passo 1:** Teste: com memory store, `setSettings({ focusMinutes: 50 })` → `getSettings()` traz `timer.focusMinutes === 50`; `watchSettings` com outro valor → store do Zustand reflete sem disparar novo `saveSettings`.
- [ ] **Passo 2:** FAIL → implementar (o `AuthGate` assina `watchSettings` após o login) → PASS.
- [ ] **Passo 3:** Commit "Tempos do Pomodoro sincronizados na conta".

## Task 9: Limpeza, verificação no navegador e publicação

**Files:**
- Modify: `package.json` (remover `dexie-react-hooks` e `fake-indexeddb`; manter `dexie` para a migração), `vitest.config.ts` (só `src/test/setup.ts`), `PLANO.md` (seção sobre login/nuvem; tirar "local-first, sem backend")

- [ ] **Passo 1:** `npx vitest run` e `npm run test:rules` → PASS; `npm run build` → OK, sem imports de `dexie-react-hooks`.
- [ ] **Passo 2: Verificação no navegador** (`npm run build` + preview com `.env.local`), em tela de celular:
  1. Dados de exemplo no app **antigo** (commit `8057426`), depois abrir a versão nova → criar conta → tela de migração com as contagens → Enviar → dados aparecem; console do Firebase mostra `users/{uid}/...`.
  2. DevTools → Network → Offline: criar matéria, marcar tópico, avaliar cartão, rodar o timer → tudo aparece na hora; voltar online → documentos chegam no console.
  3. Recarregar offline → app abre logado com os dados.
  4. Sair → login; IndexedDB `firestore/*` vazio; entrar com **outra conta** → vazia e **sem** oferta de migração.
  5. Mudar Pomodoro para 50/10 num navegador → outro navegador logado na mesma conta mostra 50/10.
  6. Console sem erros; viewport de volta para desktop.
  7. Console do Firebase → Firestore → Uso: anotar leituras do dia de teste, para comparar com o limite grátis na primeira semana.
- [ ] **Passo 3:** Commit "Remove dependências do banco antigo e atualiza o PLANO".
- [ ] **Passo 4:** Pedir ao dono: variáveis na Vercel (Task 0, passo 6) e aprovação do push. Depois do deploy, sugerir desligar novos cadastros no console (Authentication → Configurações → Ações do usuário → desmarcar "Permitir criação de contas") quando os dois tiverem conta.
