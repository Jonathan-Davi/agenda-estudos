# Agenda de Estudos — Plano do projeto

PWA pessoal para organizar os estudos de **faculdade** e **concurso**. Usado em um único aparelho, com os dados salvos localmente (sem backend e sem login).

Protótipo aprovado: https://claude.ai/artifact/TtM6rPpMdvf9zFqjcWmMU6

## Stack

| Camada | Escolha |
|---|---|
| Base | React + TypeScript + Vite |
| PWA | vite-plugin-pwa (Workbox): instalável e offline |
| Estilo | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Dados | IndexedDB via Dexie.js + `dexie-react-hooks` (`useLiveQuery`) |
| Estado de UI | Zustand (timer, preferências) |
| Rotas | React Router |
| Datas | date-fns (locale pt-BR) |
| Ícones | lucide-react |
| Gráficos | Feitos à mão com CSS (sem biblioteca: os gráficos são simples e o app fica mais leve) |
| Deploy | Vercel (https://agenda-estudos-gamma.vercel.app) |

Decisões:
- **Local-first, um só aparelho.** Tudo fica no IndexedDB. Na primeira abertura, o app chama `navigator.storage.persist()` para o navegador não apagar os dados.
- **Backup em JSON** (exportar/importar) faz parte do MVP, porque os dados existem só no aparelho.
- O acesso ao banco fica isolado em `src/db/`. Os componentes não falam com o Dexie direto, só por meio de hooks e repositórios.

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

### Talvez
- Sincronização na nuvem

## Design

- Mobile-first e responsivo: barra inferior no celular, lateral no desktop.
- Tema escuro como padrão.
- Fontes: **Space Grotesk** (títulos) e **Inter** (texto).
- A cor da matéria aparece em todo lugar: agenda, timer, listas, gráficos.
- Etiqueta de trilha: faculdade em azul (`#7FB2FF`), concurso em laranja (`#F2A65A`).

Tokens de cor:

| Token | Valor |
|---|---|
| `bg` | `#14161B` |
| `surface` | `#1E2129` |
| `surface-2` | `#1A1D24` |
| `border` | `#262A33` |
| `text` | `#ECEDEF` |
| `text-2` | `#C9CDD4` |
| `muted` | `#9AA0AA` |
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
