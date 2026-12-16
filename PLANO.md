# Agenda de Estudos — Plano do projeto

PWA pessoal para organizar os estudos de **faculdade** e **concurso**. Usado por duas pessoas, com login e os dados salvos na nuvem (Firebase), funcionando também offline.

Protótipo aprovado: https://claude.ai/artifact/TtM6rPpMdvf9zFqjcWmMU6

## Stack

| Camada | Escolha |
|---|---|
| Base | React + TypeScript + Vite |
| PWA | vite-plugin-pwa (Workbox): instalável e offline |
| Estilo | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Dados | Firebase Auth (e-mail e senha) + Firestore com cache offline; Dexie só para ler os dados antigos na migração |
| Estado de UI | Zustand (timer, preferências) |
| Rotas | React Router |
| Datas | date-fns (locale pt-BR) |
| Ícones | lucide-react |
| Gráficos | Feitos à mão com CSS (sem biblioteca: os gráficos são simples e o app fica mais leve) |
| Deploy | Vercel (https://agenda-estudos-gamma.vercel.app) |

Decisões:
- **Login e nuvem.** Os dados ficam no Firestore, em `users/{uid}`; o cache offline do Firestore deixa o app usável sem internet. Veja a seção "Login e nuvem".
- **Backup em JSON** (exportar/importar) continua nos Ajustes.
- O acesso aos dados fica isolado em `src/db/` (interface `DataStore`, com Firestore em produção e memória nos testes). Os componentes só falam com hooks e repositórios.

## Conceitos

- **Trilha**: um objetivo de estudo, do tipo `faculdade` ou `concurso`. Ex.: "Faculdade – 5º semestre", "Concurso TRT".
- **Matéria**: pertence a uma trilha e tem cor e meta semanal.
- **Tópico**: conteúdo de uma matéria. No concurso, os tópicos vêm do edital.
- **Prazo**: prova, trabalho, entrega ou simulado com data.
- **Bloco**: horário planejado na agenda.
- **Sessão**: tempo estudado de fato, registrado pelo timer.
- **Registro de questões**: questões resolvidas e acertos.
- **Revisão** (v2): revisão espaçada de um tópico concluído.

## Modelo de dados

```ts
Track         { id, name, type: 'faculdade' | 'concurso', color, examDate? }
Subject       { id, trackId, name, color, weeklyGoalMinutes, archived }
Topic         { id, subjectId, title, status: 'todo' | 'doing' | 'done', order, completedAt? }
Deadline      { id, subjectId, kind: 'prova' | 'trabalho' | 'entrega' | 'simulado', title, date, done }
ScheduleBlock { id, subjectId, topicId?, date, start, end }   // horários "HH:mm"
StudySession  { id, subjectId, topicId?, startedAt, durationMinutes, type: 'pomodoro' | 'livre' }
QuestionLog   { id, subjectId, topicId?, date, total, correct }
Review        { id, topicId, dueDate, doneAt? }               // v2
```

## Funcionalidades

### MVP
- [x] Trilhas e matérias (CRUD, cor, meta semanal)
- [x] Tópicos por matéria, com status
- [x] Importar edital: colar o texto, e cada linha vira um tópico
- [x] Prazos (provas, trabalhos, entregas, simulados) com contagem regressiva
- [x] Tela **Hoje**: sequência de dias, contagens regressivas, tempo estudado no dia, blocos planejados
- [x] **Agenda** semanal com blocos por dia (com repetição semanal e atalho para o Timer)
- [x] **Timer**: Pomodoro 25/5 e modo livre, salva a sessão ao terminar
- [x] Registro de questões (total/acertos), com percentual por matéria e por tópico
- [x] Backup: exportar/importar JSON (Ajustes)
- [ ] PWA instalável e offline

### v2
- [x] Revisão espaçada (1, 7 e 30 dias após concluir um tópico)
- [x] Estatísticas: horas por matéria, heatmap, evolução dos acertos
- [x] Notificações e lembretes (aviso de bloco e resumo do dia; só com o app aberto ou em segundo plano, porque não há servidor de push)
- [x] Tempos do Pomodoro configuráveis (Ajustes)
- [x] Versão do app e "Procurar atualização" nos Ajustes
- [x] Revisões para tópicos concluídos antes da v2 (as atrasadas viram uma só, para hoje)
- [x] Flashcards por matéria (repetição espaçada estilo Anki simplificado: errei / lembrei / fácil; criar um a um ou colando vários)

### Login e nuvem
- [x] Firebase Auth com e-mail e senha; `AuthGate` decide entre carregamento, login, migração e app
- [x] Dados em `users/{uid}/{tabela}/{id}`; regras: só o dono lê e grava
- [x] Cache offline (persistência multiabas); gravações não esperam o servidor
- [x] Migração dos dados que estavam no aparelho (Dexie) para a conta; o Dexie só é apagado depois de a nuvem confirmar
- [x] Tempos do Pomodoro na conta (`settings.timer`)
- Lembretes e o timer em andamento continuam no aparelho (localStorage)
- Plano grátis (Spark): sem Cloud Functions

### Gerador da semana
- [x] Horários livres de cada dia em Ajustes (`settings.availability`, na conta)
- [x] Botão **Gerar semana** na Agenda: blocos de 50 min com 10 de pausa, só nos horários livres que sobram
- [x] Tempo por matéria segue a meta semanal; prova ou simulado em até 30 dias dobra a prioridade (até 60: ×1,5)
- [x] Cada bloco já vem com o próximo tópico pendente; tópicos já planejados na semana ficam por último
- [x] Prévia antes de gravar: trocar matéria, tirar bloco, Aplicar; nada que já está na Agenda é alterado

### Assistente com IA
- [x] Chat em `/assistente` (botão ✨ na tela Hoje), com sugestões, aviso sem internet e "Nova conversa"
- [x] Função na Vercel (`api/assistente.ts`) confere o login do Firebase e chama o Gemini; a chave `GEMINI_API_KEY` fica só no servidor
- [x] A IA propõe trilhas, matérias, tópicos e cartões; nada é gravado sem tocar em **Criar**, e cada proposta só cria uma vez
- [x] Conversa guardada só no aparelho (últimas 50 mensagens), apagada ao sair da conta
- [ ] Questões de múltipla escolha criadas pela IA

### Banco de questões
- [x] Questões por tópico, de múltipla escolha (2 a 5 alternativas) ou abertas (autocorreção), com dificuldade fácil, médio ou difícil
- [x] Criar, editar e apagar na aba Questões da matéria; banco agrupado por tópico com o último resultado
- [x] Baterias com filtros (tópico, dificuldade, só as que errei, só as que nunca fiz) e quantidade; resumo com "Refazer as erradas"
- [x] Cada resposta entra no aproveitamento (um registro por tópico por bateria)
- [x] Importação pelo arquivo JSON (`questoes` dentro da matéria); questões entram no backup e saem com a matéria
- [ ] Questões criadas pelo Assistente com IA

## Design

- Mobile-first e responsivo: barra inferior no celular, lateral no desktop.
- Visual "Noite de estudo" (inspirado em Linear e Superhuman): fundo quase preto, cartões com borda fina, um só roxo de destaque (botão principal, item ativo, foco) e o painel "Estudado hoje" em índigo.
- Fonte: **Inter** em tudo; títulos com letras mais juntas, rótulos de seção pequenos em maiúsculas e horários em fonte monoespaçada.
- A cor da matéria aparece em todo lugar: agenda, timer, listas, gráficos.
- Etiqueta de trilha: faculdade em azul (`#7FB2FF`), concurso em laranja (`#F2A65A`).

Tokens de cor:

| Token | Valor |
|---|---|
| `bg` | `#08090C` |
| `surface` | `#0F1011` |
| `surface-2` | `#121315` |
| `surface-3` | `#1C1D21` |
| `border` | `#23252A` |
| `text` | `#F7F8F8` |
| `text-2` | `#D0D6E0` |
| `muted` | `#8A8F98` |
| `accent` | `#6D5EE8` (texto: `#A99CFF`) |
| `hero` | `#15132B` (borda `#2E2A55`) |
| `success` | `#7BC8A4` |

Navegação: Hoje · Agenda · Matérias · Timer · Stats.

## Estrutura de diretórios

```
agenda_estudos/
├── public/icons/            # ícones do PWA
├── src/
│   ├── app/                 # App, rotas, layout e navegação
│   ├── features/
│   │   ├── today/
│   │   ├── schedule/
│   │   ├── subjects/        # trilhas, matérias, tópicos, edital
│   │   ├── questions/       # registro de questões e aproveitamento
│   │   ├── timer/
│   │   ├── deadlines/
│   │   ├── settings/        # ajustes: dados de exemplo, apagar tudo, backup
│   │   └── stats/           # estatísticas e gráficos
│   ├── db/                  # schema, tipos, repos/ (escrita), hooks.ts (leitura), seed.ts
│   ├── components/ui/       # componentes genéricos
│   ├── lib/                 # utilidades (datas, cores, revisões)
│   ├── stores/              # Zustand
│   ├── index.css            # Tailwind + tokens
│   └── main.tsx
├── index.html
├── vite.config.ts
└── package.json
```

## Ordem de desenvolvimento

1. ~~Base do projeto: Vite, Tailwind, PWA, rotas, layout com navegação~~
2. ~~Banco (Dexie) e dados de exemplo~~
3. ~~Trilhas, matérias e tópicos (incluindo importar edital)~~
4. ~~Timer e sessões~~
5. ~~Agenda e prazos~~
6. ~~Tela Hoje~~
7. ~~Registro de questões~~
8. ~~Backup JSON~~
9. ~~Deploy~~ — MVP completo
