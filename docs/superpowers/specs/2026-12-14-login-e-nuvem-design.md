# Login e dados na nuvem (Firebase) — design

Data: 2026-12-14 · Status: aguardando aprovação

## Por que

Hoje a Agenda de Estudos guarda tudo só no aparelho (IndexedDB via Dexie). Duas pessoas usam o app publicado
(o dono e a namorada), cada uma no próprio celular, cada uma com a sua agenda. O dono quer:

1. **Login**, para que só a dona dos dados veja a agenda.
2. **Dados num banco na nuvem**, em vez de só no aparelho — para não perder tudo ao trocar de celular ou limpar
   o navegador, poder abrir a agenda em outro aparelho e ter uma base para a próxima etapa (IA com Gemini).

O app **precisa continuar funcionando sem internet** (abrir a agenda, rodar o timer, marcar tópico, estudar
cartões), sincronizando quando a conexão volta. Isso foi confirmado pelo dono.

## Objetivos

- Login com conta própria; cada pessoa vê e altera só os próprios dados.
- Todos os dados de estudo ficam no Firestore, por usuário, e aparecem em qualquer aparelho em que a pessoa entrar.
- O app abre e funciona offline depois do primeiro login no aparelho; as alterações feitas offline sobem sozinhas.
- Quem já usa o app não perde nada: no primeiro login, os dados que estão no aparelho vão para a conta.
- As telas continuam iguais; a mudança fica na camada de dados.

## Fora do escopo (agora)

- IA com Gemini (próxima etapa; esta deixa o terreno pronto).
- Compartilhar dados entre pessoas, agenda em grupo, ver o progresso do outro.
- Login com Google (pode vir depois; ver "Decisões").
- Mudanças visuais além das telas novas de login e de migração.

## O que seria um fracasso mesmo "funcionando"

- Perder qualquer dado que hoje está no aparelho de alguém.
- O app deixar de abrir ou de salvar sem internet.
- Uma pessoa conseguir ler ou alterar dados de outra.
- Ao sair da conta num aparelho, os dados continuarem visíveis para quem pegar o aparelho.
- Estourar o plano gratuito do Firebase com o uso normal de duas pessoas.

## Restrições

- Plano gratuito do Firebase (Spark): Auth + Firestore (1 GiB, ~50 mil leituras e ~20 mil gravações por dia).
  Sem Cloud Functions (exigem plano pago).
- Continua um PWA estático na Vercel (deploy automático a cada push na main). Sem servidor próprio.
- Stack atual: React 19, TypeScript, Vite, vite-plugin-pwa, Tailwind v4, react-router, Zustand, date-fns, Vitest.
- O dono e a namorada já têm dados no Dexie (banco `agenda-estudos`, versão 2, 9 tabelas). Todo o modelo de
  dados está em `src/db/types.ts`; ids são UUIDs gerados no cliente (`newId`).
- Toda conta e configuração no console do Firebase é feita pelo dono (criar projeto, ativar login, criar o banco).
  O plano deve dizer exatamente o que ele clica e quais valores copia.

## Abordagens consideradas

| | Como | Prós | Contras |
|---|---|---|---|
| **A. Firebase Auth + Firestore** ✅ escolhida | Firestore com cache persistente no aparelho vira o banco do app; Dexie sai | Offline e sincronização prontos e testados pelo Google; grátis para este uso; caminho oficial para chamar o Gemini depois (Firebase AI Logic) sem servidor nem chave exposta | Reescrever a camada de dados; transações viram gravações em lote; NoSQL e dependência do Google |
| B. Dexie local + sincronização com Supabase | Dexie continua o banco; código próprio sincroniza com Postgres | Telas e consultas não mudam; SQL no servidor | Sincronização (alterações, exclusões, conflitos) escrita à mão — maior risco de perder dados; projeto grátis pausa após 1 semana sem uso |
| C. Dexie Cloud | Serviço de sincronização da própria Dexie | Menor mudança de código | Fornecedor pequeno, planos pagos para crescer |

O dono escolheu **A**.

## Design

### Arquitetura

- **Firebase JS SDK (modular)**: `firebase/app`, `firebase/auth`, `firebase/firestore`.
- Firestore inicializado com `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`: leituras e
  gravações funcionam offline e sincronizam ao reconectar.
- Configuração do projeto (apiKey, authDomain, projectId, appId…) em variáveis `VITE_FIREBASE_*` (`.env.local` no
  computador, Environment Variables na Vercel). Esses valores não são segredo; quem protege os dados são as regras
  de segurança.
- **Regras de segurança** versionadas no repositório (`firestore.rules`) e publicadas pelo Firebase CLI:
  só o usuário autenticado `uid` lê e grava em `users/{uid}/**`; todo o resto é negado.

### Modelo de dados no Firestore

```
users/{uid}                      ← documento do usuário: { createdAt, migratedFromDeviceAt?, settings: { timer } }
users/{uid}/tracks/{id}
users/{uid}/subjects/{id}
users/{uid}/topics/{id}
users/{uid}/deadlines/{id}
users/{uid}/blocks/{id}
users/{uid}/sessions/{id}
users/{uid}/questionLogs/{id}
users/{uid}/reviews/{id}
users/{uid}/flashcards/{id}
```

- Uma subcoleção por tabela atual, com os mesmos campos e o mesmo `id` (o id do documento = o `id` do objeto).
  Mantém os tipos de `src/db/types.ts`, o formato do backup e a importação de conteúdo sem conversão.
- Campos opcionais ausentes ficam ausentes (o Firestore não aceita `undefined`: usar `ignoreUndefinedProperties`
  ou limpar antes de gravar).

### Login

- **E-mail e senha** (Firebase Auth), com telas de **Entrar**, **Criar conta** e **Esqueci a senha** (e-mail de
  redefinição do próprio Firebase). Funciona igual no navegador e no app instalado (inclusive iPhone), onde o login
  com Google por popup/redirecionamento costuma falhar.
- A sessão fica salva no aparelho (persistência padrão do Auth em IndexedDB): quem já entrou abre o app offline
  direto na agenda. Só o primeiro login de cada aparelho precisa de internet.
- Todas as rotas exigem usuário logado; sem sessão, o app mostra a tela de login. Enquanto o Auth ainda está
  descobrindo se há sessão, mostra a tela de carregamento (com o ícone).
- **Ajustes** ganha uma seção "Conta": e-mail da conta e botão **Sair**.
- Cadastro aberto: qualquer pessoa com o link pode criar conta, mas só vê os próprios dados. O plano deve mencionar
  ao dono que ele pode desligar novos cadastros no console depois que os dois tiverem conta.

### Camada de dados

A interface usada pelas telas não muda: os mesmos 20 ganchos (`src/db/hooks.ts`, que retornam `undefined`
enquanto carregam) e as mesmas funções dos repositórios (`src/db/repos/*`). Muda a implementação:

- **Leituras reativas**: um gancho genérico sobre `onSnapshot` substitui `useLiveQuery`, com as consultas
  equivalentes por coleção do usuário logado. Ordenações e filtros compostos que exigiriam índice composto podem
  ser feitos no cliente (decisão do construtor, caso a caso).
- **Gravações**: `setDoc`/`updateDoc`/`deleteDoc` e `writeBatch`. **Atenção:** offline, a promessa de uma
  gravação só resolve quando o servidor confirma. Os repositórios não podem esperar essa confirmação (senão a tela
  trava sem internet); a alteração já aparece na hora pelo cache local.
- **Operações em várias tabelas** (hoje `db.transaction`: apagar trilha/matéria/tópico em cascata, concluir tópico
  criando revisões, avaliar cartão, importar conteúdo, carregar dados de exemplo, restaurar backup, apagar tudo)
  viram **gravações em lote** (`writeBatch`, até 500 operações por lote; dividir quando passar). Transações do
  Firestore não funcionam offline, por isso não são usadas. As leituras que essas operações precisam fazer antes
  (ex.: tópicos da matéria a apagar) vêm do cache.
- O `backfillReviews` que rodava na abertura do app sai dali: roda só depois da migração e da restauração de backup.
  Na abertura, uma leitura parcial do cache podia recriar revisões já feitas (decisão da revisão final).

### Configurações

- **Tempos do Pomodoro** passam a ser salvos em `users/{uid}.settings.timer` (valem em todos os aparelhos).
- **Lembretes** continuam por aparelho (localStorage), porque a permissão de notificação é do aparelho.
- O **estado do timer em andamento** continua por aparelho (localStorage).

### Migração dos dados que já estão no aparelho

No primeiro login em um aparelho que tem dados no Dexie:

1. O app conta o que existe no Dexie e verifica se a conta já tem dados no Firestore.
2. **Conta vazia** → tela "Encontramos dados neste aparelho" com o resumo (trilhas, matérias, tópicos,
   sessões, cartões) e o botão **Enviar para a minha conta**. A tela também tem **Baixar uma cópia antes**
   (backup no formato atual), opcional: no iPhone instalado o download pode não funcionar, e a garantia real é o
   passo 4. Envia em lotes e marca `migratedFromDeviceAt` no documento do usuário.
3. **Conta com dados** → o app não mistura nada. Mostra que este aparelho tem dados antigos e oferece baixar o
   backup deles ou descartá-los; a pessoa pode depois restaurar ou importar o arquivo se quiser.
4. **Só depois que o servidor confirmar** que recebeu tudo (`waitForPendingWrites` com internet), o app apaga o
   banco Dexie do aparelho. Até lá ele continua intacto, então nada se perde se a migração for interrompida.
5. O aparelho guarda no localStorage o resultado (`migrado para uid X` ou `descartado`), para não oferecer de novo
   a cada login nem oferecer os mesmos dados a outra conta que entrar depois no mesmo aparelho.
6. Se a migração for interrompida (sem internet, app fechado), ela é retomada no próximo login: como os ids são os
   mesmos, regravar é seguro.

### Sair da conta

Ao sair: encerra o Firestore, apaga o cache local (`terminate` + `clearIndexedDbPersistence`), limpa o estado do
timer, e volta para a tela de login. Quem pegar o aparelho depois não vê nada. (Se houver alterações feitas offline
que ainda não subiram, avisar antes de sair, pois seriam perdidas.)

### O que continua funcionando como hoje

- **Backup** (exportar/restaurar arquivo JSON) e **Importar conteúdo** (CSV/JSON): mesmos formatos, agora lendo e
  gravando no Firestore. Restaurar continua substituindo tudo, mas só dentro da conta logada.
- **Dados de exemplo** e **Apagar tudo**: operam na conta logada.
- Lembretes, timer, revisões espaçadas, cartões, estatísticas: mesma lógica.

### Testes

- As regras puras (agenda de revisões, SM-2 dos cartões, timer, leitura de CSV/JSON, etc.) continuam com os testes
  atuais.
- Os testes que hoje usam `fake-indexeddb` para testar repositórios precisam de um substituto. Preferência:
  **Firebase Emulator Suite** (Firestore + Auth) nos testes de repositório e das regras de segurança. O emulador
  exige Java 21; o computador do dono tem Java 17 (instalar o 21 faz parte do plano, ou o construtor escolhe outra
  forma de testar e explica).
- Teste das regras de segurança: um usuário não lê nem grava em `users/{outro}`.
- Verificação manual no navegador: login, uso offline (DevTools → Offline), sincronização ao voltar, migração com
  dados de exemplo no Dexie, sair da conta limpando os dados.

## Decisões que ficaram com o construtor (Claude)

- E-mail e senha em vez de Google no primeiro momento (funciona no app instalado; Google pode vir depois).
- Pomodoro na nuvem; lembretes e timer em andamento por aparelho.
- Migração só para conta vazia; o Dexie é apagado só depois de o servidor confirmar o recebimento; backup antes é
  opcional (não é confiável no iPhone instalado); o aparelho lembra para qual conta migrou e não oferece de novo.
- Cadastro aberto, com a sugestão de fechar no console depois.
- Detalhes das consultas (índices compostos vs. filtro no cliente), divisão dos lotes e organização dos arquivos.

## Riscos

- **Leituras do plano grátis**: listeners refazem leituras ao reabrir o app depois de um tempo. Com poucos milhares
  de documentos por pessoa deve sobrar folga, mas vale acompanhar o painel de uso do Firebase na primeira semana.
- **Gravações pendentes offline** são perdidas se a pessoa sair da conta ou limpar o navegador antes de sincronizar.
- **Exclusões em cascata grandes** (matéria com centenas de itens) precisam de vários lotes; se a conexão cair no
  meio de lotes já enviados ao cache, o cache local garante que todos subam depois.
