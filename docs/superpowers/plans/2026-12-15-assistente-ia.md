# Assistente com IA — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela de chat em que a IA (Gemini) conversa e propõe trilhas, matérias, tópicos e cartões, que só são gravados quando o usuário toca em Criar.

**Architecture:** Uma função da Vercel (`api/assistente.ts`) confere o ID token do Firebase e chama o Gemini com a função `propor_conteudo`; não toca no banco. O app monta o contexto (trilhas/matérias/tópicos), guarda a conversa no aparelho, valida cada proposta e grava pelo caminho da importação (`importContent`).

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Firebase Auth (cliente), `jose` (conferir token no servidor), Gemini REST `generateContent`, Vercel Functions (Web `fetch` handler).

**Spec:** `docs/superpowers/specs/2026-12-15-assistente-ia-design.md`

## Global Constraints

- Nada é gravado sem o usuário tocar em **Criar**; cada proposta pode ser criada uma única vez (também depois de recarregar).
- `GEMINI_API_KEY` só no servidor (sem prefixo `VITE_`), nunca no bundle nem no repositório; o servidor responde 401 sem token válido.
- A função não lê nem grava o Firestore; quem grava é o app, com `importContent`.
- Token: `iss = https://securetoken.google.com/<projectId>`, `aud = <projectId>`, chaves em `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`; `projectId` vem de `process.env.VITE_FIREBASE_PROJECT_ID` (já existe na Vercel).
- Modelo: `process.env.GEMINI_MODEL ?? 'gemini-flash-latest'`; endpoint `https://generativelanguage.googleapis.com/v1beta/models/<modelo>:generateContent`, header `x-goog-api-key`.
- Pedido ao servidor: no máximo 20 mensagens, cada uma com até 4000 caracteres; contexto até 60 000 caracteres; tempo limite da IA 30 s.
- Limites por proposta: 3 trilhas, 30 matérias, 300 tópicos, 100 cartões; nome até 300 caracteres, pergunta até 300, resposta até 1000.
- Contexto para a IA: até 400 títulos de tópicos; passando disso, só trilhas e matérias com o aviso "(lista de tópicos cortada)".
- Histórico no aparelho: chave `assistente:<uid>` no localStorage, últimas 50 mensagens; apagado ao sair da conta; para a IA vão as últimas 20.
- Textos em português; mensagens fixas: limite do Gemini → "O assistente atingiu o limite de hoje. Tente mais tarde."; sem internet → "O assistente precisa de internet."; proposta inválida → "Não consegui montar essa proposta: <motivo>"; 401 → "Sua sessão expirou. Entre de novo para usar o assistente."
- Commits com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push só com aprovação do dono.

## Review Focus

- **Resposta do Gemini sem texto e sem função, ou bloqueada por segurança** (`candidates` vazio / `finishReason: SAFETY`): o chat mostra "Não consegui responder agora." em vez de quebrar. → teste na Task 3.
- **Proposta com matéria cuja trilha não existe nem vem na proposta, ou `type` ausente**: trilha nova criada com o tipo informado; sem tipo válido → proposta inválida com motivo. → teste na Task 1.
- **Duas abas/aparelhos tocando Criar na mesma proposta**: a segunda vez não duplica (a importação pula repetidos) e o cartão fica "Criado". → teste na Task 1 (importar duas vezes a mesma proposta → `newCards` 0 na segunda).
- **Token de outro projeto Firebase ou expirado**: 401. → teste na Task 3.
- **Histórico corrompido no localStorage** (JSON inválido): começa conversa nova sem erro. → teste na Task 4.

---

### Task 1: Proposta — validação e importação

**Files:**
- Create: `src/features/assistant/proposal.ts`, `src/features/assistant/proposal.test.ts`
- Modify: `src/features/import/importContent.ts` (devolve `subjectIds`), `src/features/import/import.test.ts`

**Interfaces:**
- Consumes: `ParsedContent`, `ImportedTrack` de `@/features/import/contentFile`; `importContent`.
- Produces:
  ```ts
  // importContent.ts
  export interface ImportSummary { …existentes; subjectIds: string[] }   // matérias criadas ou reaproveitadas, na ordem da proposta (sem repetição)
  // proposal.ts
  export const PROPOSAL_LIMITS = { tracks: 3, subjects: 30, topics: 300, cards: 100, name: 300, front: 300, back: 1000 }
  export type ProposalResult = { ok: true; content: ParsedContent } | { ok: false; reason: string }
  export function validateProposal(raw: unknown): ProposalResult
  ```
- Regras de `validateProposal`: entrada `{ tracks: [{ name, type, subjects: [{ name, topics?: string[], cards?: [{front, back, topic?}] }] }] }`. Apara espaços; nome vazio → inválida ("matéria sem nome"); `type` diferente de `faculdade|concurso` → inválida ("trilha "X" sem tipo"); passar qualquer limite → inválida com o limite no motivo ("mais de 100 cartões"); cartão sem pergunta ou resposta é descartado com aviso em `warnings`; cartão cujo `topic` não existe é mantido (a importação já grava o cartão sem tópico nesse caso; `validateProposal` não precisa tratar). Sem nenhuma trilha → inválida ("proposta vazia").

- [ ] **Passo 1:** testes em `proposal.test.ts`: proposta válida mínima → `ok` com `ParsedContent` aparado; tipo inválido → motivo contém o nome da trilha; 101 cartões → motivo "mais de 100 cartões"; cartão sem resposta vira aviso; `null`/texto → "proposta vazia". Em `import.test.ts`: `importContent` devolve `subjectIds` de matéria nova e de matéria reaproveitada; importar a mesma proposta duas vezes → segunda com `newCards: 0`, `newTopics: 0` e os mesmos `subjectIds`.
- [ ] **Passo 2:** `npx vitest run src/features/assistant src/features/import` → FAIL; implementar → PASS.
- [ ] **Passo 3:** Commit "Assistente: validação da proposta e ids das matérias na importação".

### Task 2: Contexto para a IA

**Files:**
- Create: `src/features/assistant/context.ts`, `src/features/assistant/context.test.ts`

**Interfaces:**
- Consumes: tipos `Track`, `Subject`, `Topic`.
- Produces: `export function buildContext(tracks: Track[], subjects: Subject[], topics: Topic[]): string` — texto em português, uma trilha por bloco: `Trilha: <nome> (<tipo>)`, depois `- Matéria: <nome>` e os tópicos indentados `  · <título>` em `order`. Arquivadas ficam de fora. Mais de 400 tópicos no total → nenhum tópico listado e a linha final `(lista de tópicos cortada)`. Sem trilhas → `Nenhuma trilha cadastrada ainda.`

- [ ] **Passo 1:** testes: formato com 1 trilha/2 matérias/tópicos em ordem; matéria arquivada ausente; 401 tópicos → sem linhas `·` e com "(lista de tópicos cortada)"; vazio → "Nenhuma trilha cadastrada ainda.".
- [ ] **Passo 2:** FAIL → implementar → PASS. Commit "Assistente: contexto das trilhas".

### Task 3: Servidor na Vercel

**Files:**
- Create: `api/assistente.ts` (só `export default { fetch }` que chama o handler), `api/_lib/assistant.ts` (handler puro), `api/_lib/gemini.ts`, `api/_lib/verifyToken.ts`, `api/_lib/assistant.test.ts`, `api/_lib/gemini.test.ts`
- Modify: `package.json` (dependência `jose`), `tsconfig.node.json` (`include` ganha `"api/**/*.ts"`), `vercel.json` (rewrite vira `"source": "/((?!api/).*)"`), `vite.config.ts` (`workbox.navigateFallbackDenylist: [/^\/api\//]`)

**Interfaces:**
- Produces (contrato HTTP usado pela Task 4):
  ```ts
  // POST /api/assistente   Authorization: Bearer <idToken>
  export type ChatMessage = { role: 'user' | 'assistant'; text: string }
  export type AssistantRequest = { messages: ChatMessage[]; context: string }
  export type AssistantReply = { text: string; proposals: { kind: 'conteudo'; summary: string; content: unknown }[] }
  // erros: { error: 'unauthorized' } 401 · { error: 'bad_request' } 400 · { error: 'rate_limited' } 429 · { error: 'ai_failed' } 502
  ```
  Os tipos ficam em `api/_lib/assistant.ts` e são reexportados por `src/features/assistant/types.ts` (sem importar código de servidor no app: copiar os tipos, com comentário apontando para o contrato).
- `handleAssistant(req: Request, deps: { verify(token: string): Promise<string /* uid */>; callGemini(body: GeminiInput): Promise<AssistantReply> }): Promise<Response>` — só POST (405 nos outros); valida limites das Global Constraints (400); token ausente/inválido → 401; `callGemini` lança `RateLimitError` → 429; outro erro → 502.
- `verifyIdToken(token, projectId)` com `jose.jwtVerify` + `createRemoteJWKSet` (URL e `iss/aud` das Global Constraints); devolve `sub`.
- `callGemini({ messages, context }, { apiKey, model, fetch })`: `systemInstruction` com as regras do spec ("Contexto que a IA recebe") + o contexto; `contents` com `role` `user`/`model`; `tools: [{ functionDeclarations: [propor_conteudo] }]` com parâmetros `resumo: string` e `trilhas` (esquema OpenAPI do formato da Task 1, `name`/`type`/`subjects` obrigatórios); `toolConfig.functionCallingConfig.mode = 'AUTO'`; `AbortSignal.timeout(30000)`. Converte a resposta: partes `text` juntas em `text`; cada `functionCall` `propor_conteudo` vira uma proposta (`summary` = `args.resumo`, `content` = `{ tracks: args.trilhas }`). HTTP 429 → `RateLimitError`; sem `candidates` ou sem texto nem função → `text: 'Não consegui responder agora.'`.

- [ ] **Passo 1:** testes de `handleAssistant` com `deps` falsos: sem token → 401; `verify` lança → 401; 21 mensagens → 400; GET → 405; `callGemini` com `RateLimitError` → 429 `{error:'rate_limited'}`; sucesso → 200 com o `AssistantReply`. Testes de `callGemini` com `fetch` falso: corpo enviado tem `x-goog-api-key`, `tools[0].functionDeclarations[0].name === 'propor_conteudo'`, papel `model` para mensagens do assistente; resposta com texto + 2 `functionCall` → 2 propostas; HTTP 429 → `RateLimitError`; `{candidates: []}` e `finishReason: 'SAFETY'` → texto "Não consegui responder agora.". Teste de `verifyIdToken` com um JWKS local gerado por `jose.generateKeyPair` (injetar o conjunto de chaves): token válido → uid; `aud` de outro projeto → lança; expirado → lança.
- [ ] **Passo 2:** `npm i jose`; FAIL → implementar → PASS; `npm run build` OK.
- [ ] **Passo 3:** Commit "Assistente: função na Vercel com Gemini e conferência do login".

### Task 4: Cliente — conversa e envio

**Files:**
- Create: `src/features/assistant/types.ts`, `src/features/assistant/history.ts`, `src/features/assistant/api.ts`, `src/features/assistant/history.test.ts`, `src/features/assistant/api.test.ts`
- Modify: `src/features/account/session.ts` (`forceSignOut` apaga as chaves `assistente:*`)

**Interfaces:**
- Consumes: contrato da Task 3; `auth` de `@/lib/firebase`.
- Produces:
  ```ts
  export type StoredMessage =
    | { id: string; role: 'user'; text: string }
    | { id: string; role: 'assistant'; text: string; proposals: StoredProposal[] }
    | { id: string; role: 'error'; text: string; retry?: boolean }
  export type StoredProposal = { id: string; summary: string; content: unknown; created?: { at: string; subjectIds: string[]; newTopics: number; newCards: number } }
  export function loadHistory(uid: string): StoredMessage[]        // JSON inválido → []
  export function saveHistory(uid: string, msgs: StoredMessage[]): void   // guarda só as últimas 50
  export function clearAllHistories(): void                        // remove toda chave que começa com 'assistente:'
  export function toRequestMessages(msgs: StoredMessage[]): ChatMessage[] // só user/assistant, últimas 20
  export class AssistantError extends Error { kind: 'offline' | 'unauthorized' | 'rate_limited' | 'failed' }
  export async function askAssistant(messages: ChatMessage[], context: string, deps?: { fetch?: typeof fetch; getToken?: () => Promise<string>; online?: () => boolean }): Promise<AssistantReply>
  ```
  `askAssistant`: offline → `AssistantError('offline')` sem chamar a rede; token por `auth.currentUser.getIdToken()`; 401 → `unauthorized`, 429 → `rate_limited`, outro erro ou rede → `failed`. `errorText(kind)` devolve as mensagens fixas das Global Constraints (`failed` → "Não consegui falar com o assistente agora.").

- [ ] **Passo 1:** testes: `loadHistory` com JSON quebrado → `[]`; `saveHistory` com 60 → guarda 50 últimas; `toRequestMessages` ignora `error` e corta em 20; `clearAllHistories` só remove `assistente:*`; `askAssistant` offline não chama `fetch`; 401/429/500/rede → `kind` certo; sucesso envia `Authorization: Bearer <token>` e devolve o corpo.
- [ ] **Passo 2:** FAIL → implementar → PASS. Commit "Assistente: histórico no aparelho e envio".

### Task 5: Tela do assistente

**Files:**
- Create: `src/features/assistant/AssistantPage.tsx`, `src/features/assistant/ProposalCard.tsx`
- Modify: `src/app/router.tsx` (rota `assistente`), tela Hoje (botão `Sparkles` no cabeçalho, `aria-label="Assistente"`), `vite.config.ts` (plugin só de desenvolvimento, abaixo), `.env.example` se existir (linhas `GEMINI_API_KEY=` e `GEMINI_MODEL=` comentadas)

**Interfaces:**
- Consumes: Tasks 1, 2, 4; hooks `useTracks`, `useSubjects({ includeArchived: false })`, tópicos (`useWatch<Topic>('topics', [], [])`); uid do usuário logado (`auth.currentUser.uid` ou o hook do `AuthGate`).
- Tela: cabeçalho "Assistente" com botão **Nova conversa** (pede confirmação). Lista de balões (usuário à direita em `bg-accent`, assistente à esquerda em `bg-surface-2`). Conversa vazia: texto curto e 3 sugestões tocáveis — "Montar uma trilha a partir do edital", "Criar cartões de um tópico", "Sugerir tópicos para uma matéria" — que preenchem o campo. Campo de texto (cresce até 5 linhas) + botão enviar; Enter envia, Shift+Enter quebra linha; desativado e aviso fixo quando offline (`navigator.onLine` + eventos `online/offline`). Enquanto espera: balão "pensando…". Erro: balão `error` com **Tentar de novo** que reenvia a última mensagem do usuário sem duplicar.
- `ProposalCard`: ao montar, `validateProposal(content)`; inválida → texto "Não consegui montar essa proposta: <motivo>". Válida → `importContent(content, { dryRun: true })` e mostra o resumo ("1 trilha nova · 3 matérias · 42 tópicos · 20 cartões · 5 repetidos serão pulados"), `<details>` com a lista completa, botões **Descartar** (esconde o cartão, marca no histórico) e **Criar**. Criar → `importContent(content)` e grava `created` no histórico; cartão passa a "Criado: N tópicos e M cartões" com link para `/materias/<subjectIds[0]>` (e "ver todas" para `/materias` se houver mais de uma).
- Plugin de desenvolvimento em `vite.config.ts` (`apply: 'serve'`): atende `POST /api/assistente` carregando `api/_lib/assistant.ts` via `server.ssrLoadModule`. `verify`: se `VITE_FIREBASE_EMULATOR === 'true'`, aceita o token do emulador e lê o `sub` sem conferir assinatura; senão usa `verifyIdToken`. `callGemini`: com `GEMINI_API_KEY` no `.env.local` usa o real; sem chave, devolve uma resposta falsa fixa com uma proposta de exemplo (trilha "Exemplo", 1 matéria, 2 tópicos, 2 cartões) para testar a tela. Nada disso entra no build (só `serve`).

- [ ] **Passo 1:** `npx vitest run` e `npm run build` OK. Commit "Assistente: tela de chat e cartão de proposta".

### Task 6: Verificação no navegador e documentação

**Files:**
- Modify: `PLANO.md` (seção "Assistente com IA")

- [ ] **Passo 1:** emuladores + app em modo emulador (como no gerador), tela de celular: conta de teste local → dados de exemplo → Hoje → Assistente → sugestão → enviar → cartão de proposta (resposta falsa do plugin) com resumo → Criar → "Criado" com link que abre a matéria → recarregar: conversa e "Criado" continuam, sem botão Criar. Tentar de novo depois de um erro (parar o servidor). Offline (DevTools) → aviso e campo desativado. Sair da conta → `assistente:*` removido. Console sem erros.
- [ ] **Passo 2:** parar emulador/servidor, apagar `.env.emulator.local`, reverter `.claude/launch.json`.
- [ ] **Passo 3:** PLANO.md + commit "Assistente no PLANO". Passar ao dono: criar chave no Google AI Studio, colocar `GEMINI_API_KEY` na Vercel (Produção e Preview, tipo secreto) e pedir aprovação para enviar.
