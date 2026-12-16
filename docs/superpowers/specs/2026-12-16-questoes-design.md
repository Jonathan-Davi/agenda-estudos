# Banco de questões — design

## Intenção

Hoje a aba **Questões** da matéria só guarda registros manuais do tipo "fiz 20, acertei 15" (`QuestionLog`) e mostra o aproveitamento por tópico. Não existe questão com enunciado dentro do app.

O dono quer **praticar** o conteúdo de cada tópico logo depois de estudá-lo (por exemplo, depois das aulas da playlist de Matemática) e ver onde erra. Para isso o app passa a ter um **banco de questões por tópico**, com questões de **múltipla escolha** e **abertas**, cada uma com dificuldade **fácil, médio ou difícil**, que podem ser criadas à mão ou importadas em lote por arquivo. O primeiro uso previsto é um arquivo gerado pelo Claude com questões para todos os tópicos da trilha "Matemática – Ensino Médio (Prof. Ferretto)".

## Metas

- Guardar questões ligadas a uma matéria e (opcionalmente) a um tópico, sincronizadas na nuvem como os cartões.
- Resolver questões em **baterias**: escolher tópico, dificuldade, filtro e quantidade; responder uma por vez; ver o resumo no fim.
- Múltipla escolha corrigida pelo app; aberta com **autocorreção** (a pessoa vê a resposta esperada e marca "Acertei" ou "Errei").
- O resultado da bateria alimenta o aproveitamento por tópico que a aba Questões já mostra.
- Criar, editar e apagar questões à mão.
- Importar questões pelo arquivo JSON de importação já existente, inclusive para uma trilha e matéria que já existem.

## Fora do escopo (não-metas)

- Correção de questão aberta pela IA.
- Questão errada voltando sozinha (revisão espaçada). A questão só guarda o último resultado; a pessoa refaz quando quiser com o filtro "só as que errei".
- Gerar questões pelo Assistente com IA (fica para depois; o assistente continua só com trilhas, matérias, tópicos e cartões).
- Fórmulas renderizadas (LaTeX). O texto é simples, com Unicode (x², √, ≤, log₂) e quebras de linha preservadas.
- Imagens em questões.
- Questões no CSV de importação (só JSON).
- Questões na tela Hoje ou na tela de Estudar dos cartões.

## Antimetas (o que tornaria isso um fracasso mesmo funcionando)

- Misturar questões com a revisão de cartões.
- Depender de internet ou da IA para resolver ou corrigir questões.
- Criar uma estatística paralela à que a aba Questões já mostra.

## Restrições

- Mesma pilha do app: React 19, TS, Zustand, Tailwind v4, `store()` sobre Firestore em `users/{uid}`. As regras do Firestore já cobrem qualquer coleção nova sob `users/{uid}`.
- Funciona offline como o resto do app (a escrita vai para o cache local e sincroniza depois).
- Celular primeiro: a bateria tem de caber e ser confortável numa tela de 375 px.
- Volume esperado: centenas de questões por matéria (a trilha de Matemática deve receber 300–450).

## Abordagens consideradas

1. **Tipo de dado novo, "questões", guardado como os cartões (escolhida).** Tabela própria, sincroniza, entra no backup, é apagada com a matéria. Mais peças novas (tabela, tela de bateria, formulário, importação), mas mantém questões separadas dos cartões.
2. **Acrescentar campos de questão aos cartões.** Reaproveita código, mas mistura questões com a revisão de cartões, contra a decisão de "só registrar", e complica a tela de cartões. Descartada.
3. **Questões só por arquivo, no próprio aparelho.** Mais rápido, mas sem criação manual e sem sincronizar entre aparelhos. Descartada.

O dono escolheu a 1.

## Decisões do dono

- Questões de múltipla escolha e abertas.
- Dificuldade fácil, médio ou difícil.
- Aberta: autocorreção.
- Questão errada: só registra o último resultado; filtro "só as que errei" na hora de montar a bateria.
- Dados: tabela nova, como os cartões.
- Entram por criação manual e por arquivo.

## O design

### Dados

Tabela nova `questions` (coleção sob `users/{uid}`), tipo `Question`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string | |
| `subjectId` | string | obrigatório |
| `topicId` | string? | opcional, como nos cartões |
| `kind` | `'choice' \| 'open'` | múltipla escolha ou aberta |
| `difficulty` | `'easy' \| 'medium' \| 'hard'` | |
| `statement` | string | enunciado, não vazio |
| `options` | string[]? | só em `choice`: de 2 a 5 alternativas, não vazias |
| `correctIndex` | number? | só em `choice`: índice da alternativa certa |
| `answer` | string? | só em `open`: resposta esperada, não vazia |
| `explanation` | string? | resolução, opcional nos dois tipos |
| `createdAt` | string | instante ISO |
| `lastResult` | `'correct' \| 'wrong'`? | ausente = nunca respondida |
| `lastAnsweredAt` | string? | instante ISO da última resposta |

Integração com o que existe:
- `questions` entra em `BACKUP_TABLES`. Backup antigo sem a tabela continua restaurando (a leitura já trata tabela ausente como vazia).
- **Cuidado (decisão do autor):** a migração dos dados locais antigos (`src/db/legacy/dexie.ts`) lê cada tabela de `BACKUP_TABLES` no Dexie, que não tem `questions`; `legacyDb.table('questions')` falharia. A migração passa a usar a lista antiga fixa (sem `questions`), com teste.
- `deleteSubjectsCascade` apaga as questões da matéria (entra em `BY_SUBJECT`).
- `deleteTopic` não apaga as questões do tópico: tira o `topicId` no mesmo `write`, como faz com os cartões. Elas aparecem como "Sem tópico".

### Aba Questões da matéria

A aba passa a ter, de cima para baixo:
1. Botões **Resolver questões** (abre a montagem da bateria; desativado se a matéria não tem questões) e **Nova questão**.
2. O aproveitamento por tópico e o histórico de registros, como hoje, com o botão **Registrar questões** mantido para quem resolve questões fora do app.
3. **Banco de questões**: lista das questões da matéria agrupadas por tópico na ordem dos tópicos (Sem tópico por último). Cada linha mostra o começo do enunciado, o tipo, a dificuldade e o último resultado (✓, ✗ ou nada). Tocar abre a edição. Com muitas questões, cada grupo de tópico começa recolhido, mostrando só o nome e a contagem.

### Montar a bateria

Diálogo (decisão do autor), aberto pelo botão Resolver questões, com:
- **Tópico:** "Todos" ou um tópico da matéria (só os que têm questões).
- **Dificuldade:** Todas, Fácil, Médio, Difícil.
- **Quais:** Todas, Só as que errei, Só as que nunca fiz.
- **Quantidade:** 5, 10, 20 ou Todas. Se houver menos questões que o pedido, usa as que houver.
- Mostra quantas questões atendem aos filtros; "Começar" desativado quando são 0.

As questões são sorteadas entre as que atendem aos filtros. A ordem das alternativas não é embaralhada (permite alternativas como "Nenhuma das anteriores").

### Resolver

Uma questão por vez, rota própria (ex.: `/materias/:id/questoes/resolver`), com cabeçalho mostrando tópico, dificuldade e progresso (3/10).

```
Logaritmo · 05. Propriedades Operatórias        [Médio]   3/10
──────────────────────────────────────────────
Se log 2 = a e log 3 = b, quanto vale log 12?

 ( ) a + b        ( ) 2a + b
 ( ) a + 2b       ( ) 2ab
                               [ Responder ]
```

- **Múltipla escolha:** escolhe uma alternativa e toca em Responder. O app marca acerto ou erro, destaca a alternativa certa (e a escolhida, se errada) e mostra a resolução, se houver. Botão Próxima.
- **Aberta:** campo de texto opcional para escrever a resposta; botão **Ver resposta** mostra a resposta esperada e a resolução; botões **Acertei** e **Errei**.
- Ao responder, a questão grava na hora `lastResult` e `lastAnsweredAt`.
- Botão **Encerrar** sempre disponível: vai para o resumo com as respondidas até ali.
- **Resumo:** acertos/total da bateria e por tópico, com lista das questões erradas (enunciado curto). Botões "Refazer as erradas" (nova bateria só com elas) e "Voltar para a matéria".
- **Registro no aproveitamento (decisão do autor):** a bateria grava no `QuestionLog` a cada resposta, para nada se perder se a pessoa sair no meio. Na primeira resposta de um tópico dentro da bateria, cria um registro (data de hoje, total 1, acertos 0 ou 1); nas seguintes do mesmo tópico, atualiza esse mesmo registro. Questões sem tópico usam um registro sem tópico. Resultado: um registro por tópico por bateria, como se a pessoa tivesse usado "Registrar questões" no fim. Bateria sem respostas não grava nada.
- **Estado da bateria (decisão do autor):** fica só em memória (questões sorteadas, posição, respostas). Recarregar a página ou sair volta para a matéria; o que já foi respondido está gravado. "Refazer as erradas" monta a nova bateria a partir dessa memória.

### Criar e editar

Formulário (diálogo, como o de cartões): tipo, tópico (ou nenhum), dificuldade, enunciado; em múltipla escolha, de 2 a 5 alternativas com marcação da certa (começa com 4 campos, botões para adicionar e remover); em aberta, resposta esperada; resolução opcional. Validação conforme a tabela de dados. Na edição, botão Apagar com confirmação. Editar uma questão não zera o último resultado.

### Importação

O formato JSON atual ganha, dentro de cada matéria, a lista opcional `questoes`:

```json
{
  "trilhas": [{
    "nome": "Matemática – Ensino Médio (Prof. Ferretto)",
    "tipo": "concurso",
    "materias": [{
      "nome": "Logaritmo",
      "questoes": [
        {
          "topico": "05. Propriedades Operatórias",
          "tipo": "multipla",
          "dificuldade": "medio",
          "enunciado": "Se log 2 = a e log 3 = b, quanto vale log 12?",
          "alternativas": ["a + b", "2a + b", "a + 2b", "2ab"],
          "correta": "B",
          "resolucao": "log 12 = log(2²·3) = 2·log 2 + log 3 = 2a + b."
        },
        {
          "topico": "08. Mudança de Base",
          "tipo": "aberta",
          "dificuldade": "facil",
          "enunciado": "Escreva log₄ 8 usando logaritmos na base 2 e calcule.",
          "resposta": "log₄ 8 = log₂ 8 / log₂ 4 = 3/2",
          "resolucao": "Mudança de base: log_b a = log_c a / log_c b."
        }
      ]
    }]
  }]
}
```

Regras:
- `tipo`: `multipla` ou `aberta`. `dificuldade`: `facil`, `medio` ou `dificil` (aceita com ou sem acento e sem diferença de maiúsculas). `correta`: letra `A`–`E` dentro do número de alternativas.
- Questão inválida (enunciado vazio, tipo ou dificuldade desconhecidos, alternativas fora de 2–5, `correta` fora da faixa, aberta sem `resposta`) é ignorada com aviso que diz a matéria e a posição.
- `topico` que não existe na matéria (nem no banco, nem na lista `topicos` do mesmo arquivo): a questão entra sem tópico, com aviso. A questão não cria tópico; quem quer tópicos novos os põe em `topicos`, como hoje (decisão do autor, igual aos cartões, que também não criam tópico).
- Questão com o mesmo enunciado já existente na matéria (comparação normalizada, como nos cartões) é pulada e contada em `skipped`.
- Trilha e matéria com o mesmo nome das existentes são reaproveitadas (comportamento atual), então um arquivo só com questões acrescenta ao que já existe.
- O resumo antes de confirmar mostra também o número de questões novas.
- O modelo de arquivo para baixar (templates) ganha um exemplo de questão de cada tipo.
- A importação inteira continua sendo um único `store().write`, que já divide em lotes de 500 operações.

## Deixado ao builder

- Componentes, nomes de arquivos e rotas exatos, seguindo o padrão das telas de cartões.
- Sorteio (qualquer embaralhamento uniforme serve).
- Visual das marcas de acerto e erro, dentro dos tokens existentes (`bg-surface-2`, `bg-accent`, etc.).

## Depois desta entrega

- Gerar o arquivo de questões da trilha de Matemática (3 por tópico, fácil/médio/difícil).
- Questões pelo Assistente com IA.
