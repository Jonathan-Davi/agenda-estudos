# Gerador automático da semana — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O usuário cadastra os horários livres da semana uma vez e a Agenda gera, com prévia, os blocos de estudo da semana seguindo as metas das matérias.

**Architecture:** Horários livres em `users/{uid}.settings.availability` (via `DataStore.saveSettings/watchSettings`, como os tempos do Pomodoro). O cálculo é uma função pura `generateWeek` em `src/features/schedule/generateWeek.ts`. A Agenda ganha um botão que abre um diálogo de prévia; **Aplicar** grava tudo num único `store().write`.

**Tech Stack:** React 19, TypeScript, date-fns, Zustand, Vitest; dados pelo `DataStore` (Firestore/memória).

**Spec:** `docs/superpowers/specs/2026-12-15-gerador-semana-design.md`

## Global Constraints

- Nunca alterar nem apagar blocos existentes; só criar novos.
- Nada é gravado sem o usuário tocar em **Aplicar** na prévia.
- Nunca criar blocos em dias passados; hoje, só a partir da próxima meia hora cheia (ex.: 14:10 → 14:30).
- Blocos de 50 min com 10 min de pausa; sobra ≥ 25 min vira bloco menor; sobra menor é descartada.
- Gravação pelo `DataStore` (`store().write`), sem esperar o servidor; funciona offline.
- Semana começa na segunda (`weekStartsOn: 1`); chave de dia 0 = segunda … 6 = domingo.
- Horários 'HH:mm' com zero à esquerda; datas 'YYYY-MM-DD' (`toISODate`).
- Textos em português, estilo "Noite de estudo"; reaproveitar `Dialog`, `Button`/`buttonClass`, `Field`, padrões de `TimerSection`.
- Commits com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push só com aprovação do dono.

## Review Focus

- **Horário livre que cruza com bloco feito à mão** (19:00–22:00 livre, bloco manual 20:00–21:00): o gerador usa 19:00–20:00 e 21:00–22:00, nunca sobrepõe. → teste em Task 2.
- **Gerar hoje às 20:40 com horário livre 19:00–22:00**: só 21:00–22:00 entra (próxima meia hora). → teste em Task 2.
- **Nenhuma matéria com meta** (todas 0): o tempo livre é dividido por igual entre as matérias ativas. → teste em Task 2.
- **Matéria arquivada ou sem tópicos pendentes**: arquivada nunca entra; sem tópicos entra com bloco sem `topicId`. → teste em Task 2.
- **Horários livres inválidos vindos da nuvem** (fim antes do início, formato errado): ignorados, sem quebrar a tela. → teste em Task 1.

---

### Task 1: Horários livres (tipo, sincronização e seção em Ajustes)

**Files:**
- Create: `src/features/schedule/availability.ts`, `src/features/schedule/availability.test.ts`, `src/features/settings/AvailabilitySection.tsx`
- Modify: `src/db/store/types.ts` (campo `availability?: Availability` em `UserSettings`), `src/features/settings/SettingsPage.tsx` (seção logo depois de `TimerSection`, com `id="horarios"` para link direto `/ajustes#horarios`)

**Interfaces:**
- Produces (`availability.ts`):
  ```ts
  export type TimeRange = { start: string; end: string }          // 'HH:mm'
  export type Availability = Record<'0'|'1'|'2'|'3'|'4'|'5'|'6', TimeRange[]>  // '0' = segunda
  export const EMPTY_AVAILABILITY: Availability
  export function sanitizeAvailability(raw: unknown): Availability   // descarta faixas inválidas, ordena por início, junta sobrepostas
  export function hasAvailability(a: Availability): boolean
  export function useAvailability(): Availability | undefined        // undefined enquanto carrega; usa currentStore()?.watchSettings
  export function saveAvailability(a: Availability): void            // currentStore()?.saveSettings({ availability: sanitizeAvailability(a) })
  ```

- [ ] **Passo 1:** testes em `availability.test.ts`:
```ts
sanitizeAvailability(undefined)                                   // EMPTY_AVAILABILITY
sanitizeAvailability({ '0': [{ start: '22:00', end: '19:00' }] })['0'] // []  (fim antes do início)
sanitizeAvailability({ '0': [{ start: '7h', end: '09:00' }] })['0']    // []  (formato)
sanitizeAvailability({ '2': [{ start: '20:00', end: '22:00' }, { start: '19:00', end: '20:30' }] })['2']
  // [{ start: '19:00', end: '22:00' }]  (ordena e junta)
hasAvailability(EMPTY_AVAILABILITY)                                // false
// com memory store: saveAvailability(x) → (await store().getSettings()).availability equals sanitizeAvailability(x)
```
- [ ] **Passo 2:** rodar `npx vitest run src/features/schedule/availability.test.ts` → FAIL; implementar → PASS.
- [ ] **Passo 3:** `AvailabilitySection` (título **Horários para estudar**, texto "Os horários livres de cada dia. O gerador da semana usa só esses horários."): uma linha por dia (Segunda … Domingo), cada faixa com dois `<input type="time">` e botão remover; botão **+ horário** por dia. Grava a cada mudança válida com `saveAvailability`. Sem usuário logado, a seção não é mostrada.
- [ ] **Passo 4:** `npx vitest run` → PASS; `npm run build` → OK. Commit "Horários livres para estudar em Ajustes".

### Task 2: Algoritmo `generateWeek`

**Files:**
- Create: `src/features/schedule/generateWeek.ts`, `src/features/schedule/generateWeek.test.ts`

**Interfaces:**
- Consumes: `Availability` (Task 1); tipos `Subject`, `Track`, `Topic`, `Deadline`, `ScheduleBlock` de `@/db/types`; `blockMinutes` de `@/db/repos`.
- Produces:
  ```ts
  export type ProposedBlock = { subjectId: string; topicId?: string; date: string; start: string; end: string }
  export type GenerateInput = {
    weekStart: string            // segunda, 'YYYY-MM-DD'
    now: Date                    // define "hoje" e a próxima meia hora
    availability: Availability
    existing: ScheduleBlock[]    // blocos já na semana
    subjects: Subject[]          // inclui arquivadas; a função filtra
    tracks: Track[]
    topics: Topic[]              // de todas as matérias ativas
    deadlines: Deadline[]        // próximos 60 dias
  }
  export function generateWeek(input: GenerateInput): ProposedBlock[]   // ordenado por data e início
  ```
- Regras (do spec, exatamente):
  1. Espaços = faixas livres de cada dia da semana a partir de hoje, menos blocos existentes; hoje começa na próxima meia hora cheia.
  2. Fatiar: 50 min + 10 min de pausa; sobra ≥ 25 min vira bloco menor.
  3. Falta por matéria = `weeklyGoalMinutes` − minutos de `existing` daquela matéria na semana (mínimo 0). Arquivadas fora.
  4. Prioridade = `(falta / meta) × urgência`; urgência 2 se a trilha tem `examDate` ou a matéria tem prazo `prova`/`simulado` não feito em até 30 dias de `now`, 1,5 se em até 60, senão 1. Desempate: mais tópicos pendentes, depois nome (localeCompare 'pt-BR'). Só matérias com falta > 0 concorrem; evitar a mesma matéria do bloco anterior no mesmo dia se outra tiver falta > 0. Cada bloco atribuído desconta seus minutos da falta.
  5. Quando nenhuma matéria com meta tiver falta, o tempo que sobra vai para as matérias ativas **sem meta** (meta 0), em rodízio (ordem: urgência, depois nome). Se não houver matéria sem meta, para — matérias com meta nunca passam da meta.
  6. Tópico: pendentes da matéria em ordem (`doing` antes de `todo`, depois `order`), um por bloco; acabou → sem `topicId`.

- [ ] **Passo 1:** testes (datas fixas; `now = new Date(2026, 11, 14, 8, 0)` = segunda 14/12 08:00, `weekStart '2026-12-14'`):
```ts
it('fatia 19:00–22:00 em 19:00–19:50, 20:00–20:50, 21:00–21:50')
it('sobra de 25 min vira bloco menor; menos que isso é descartada') // 19:00–20:25 → 19:00–19:50, 20:00–20:25 ; 19:00–20:20 → só 19:00–19:50
it('não sobrepõe bloco feito à mão')                              // livre 19–22, existente 20:00–21:00 → 19:00–19:50 e 21:00–21:50
it('ignora dias passados e, hoje, começa na próxima meia hora')   // now 20:40 seg, livre seg 19–22 → só 21:00–21:50
it('respeita a meta: matéria com meta 100 recebe 2 blocos e para') // um único espaço grande, só ela com meta
it('desconta o que já está planejado na semana')                   // meta 100, existente 50 min → 1 bloco
it('prova em até 30 dias ganha prioridade quando falta tempo')     // 2 matérias meta 100, 2 blocos de espaço, uma com examDate em 20 dias → ela pega o 1º
it('não repete a mesma matéria seguida no mesmo dia se outra precisa')
it('sem metas divide por igual entre as matérias ativas')
it('depois das metas cumpridas, a sobra vai só para matérias sem meta')
it('arquivada nunca entra; sem tópico pendente gera bloco sem topicId')
it('tópicos avançam: doing primeiro, depois todo por order')
it('é determinístico')                                              // duas chamadas iguais → toEqual
```
- [ ] **Passo 2:** `npx vitest run src/features/schedule/generateWeek.test.ts` → FAIL; implementar → PASS.
- [ ] **Passo 3:** Commit "Algoritmo do gerador da semana".

### Task 3: Prévia, aplicar e botão na Agenda

**Files:**
- Create: `src/features/schedule/GenerateWeekDialog.tsx`
- Modify: `src/db/repos/planning.ts` (`applyProposedBlocks`), `src/db/repos.test.ts` (teste), `src/features/schedule/SchedulePage.tsx` (botão)

**Interfaces:**
- Consumes: `generateWeek`, `ProposedBlock` (Task 2); `useAvailability`, `hasAvailability` (Task 1); hooks existentes `useBlocksBetween`, `useSubjects`, `useTracks`, `useDeadlines`, e os tópicos das matérias ativas.
- Produces: `export function applyProposedBlocks(blocks: ProposedBlock[]): string[]` em `planning.ts` — um único `store().write` com um `set` por bloco (id `newId()`), devolve os ids; lista vazia não chama `write`.

- [ ] **Passo 1:** teste em `repos.test.ts`: `applyProposedBlocks([a, b])` → `store().list('blocks')` tem 2 a mais com os mesmos campos; blocos que já existiam continuam iguais; `applyProposedBlocks([])` não chama `write` (spy).
- [ ] **Passo 2:** FAIL → implementar → PASS.
- [ ] **Passo 3:** botão **Gerar semana** (ícone `Sparkles` ou `Wand2` do lucide) no cabeçalho da Agenda, ao lado das setas. Sem horários cadastrados → navega para `/ajustes#horarios`. Com horários → abre `GenerateWeekDialog` para a semana exibida.
- [ ] **Passo 4:** `GenerateWeekDialog`: calcula `generateWeek` ao abrir (e de novo se os dados mudarem enquanto aberto); lista por dia (só dias com blocos) com horário, bolinha da cor e nome da matéria, tópico em texto menor; cada bloco tem um `<select>` para trocar a matéria (troca tira o tópico) e um botão remover. No topo, resumo por matéria "Xh Ymin de Zh meta". Sem nenhum bloco proposto: "Não sobrou horário livre nesta semana" ou "As metas desta semana já estão cobertas". Botões **Cancelar** e **Aplicar (N blocos)**; aplicar chama `applyProposedBlocks` e fecha.
- [ ] **Passo 5:** `npx vitest run` → PASS; `npm run build` → OK. Commit "Prévia e botão Gerar semana na Agenda".

### Task 4: Verificação no navegador e documentação

**Files:**
- Modify: `PLANO.md` (seção curta sobre o gerador)

- [ ] **Passo 1:** com `npm run emulators` e o app em modo emulador (`.env.emulator.local` com `VITE_FIREBASE_EMULATOR=true`, `npm run dev -- --mode emulator`), em tela de celular: conta de teste no emulador → dados de exemplo → Ajustes: cadastrar seg–sex 19:00–22:00 e sáb 09:00–12:00 → Agenda → Gerar semana → prévia coerente com as metas → trocar a matéria de um bloco e remover outro → Aplicar → blocos aparecem na Agenda; gerar de novo não sobrepõe. Recarregar: horários continuam em Ajustes. Console sem erros.
- [ ] **Passo 2:** apagar `.env.emulator.local`, parar emulador e servidor.
- [ ] **Passo 3:** Commit "Gerador da semana no PLANO". Pedir ao dono aprovação para enviar.
