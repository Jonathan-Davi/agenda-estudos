# Assistente com IA (chat) — desenho

**Data:** 2026-12-15 · **Status:** aprovado pelo dono na conversa ("Cartões por enquanto, pode seguir assim. Mas eu pretendo melhorar essa parte de questões")

## Para quê

O dono (e a namorada, cada um com sua conta) quer dar instruções em linguagem natural e deixar a IA fazer o
trabalho chato no app: montar uma trilha com matérias e tópicos a partir do edital, e criar material para treinar
("faz 10 cartões de Licitações"). Hoje tudo isso é digitado à mão ou importado de arquivo.

## Objetivos

- Tela **Assistente** com um chat: o usuário escreve, a IA responde em português.
- Quando a instrução pede para criar algo, a IA **propõe** o conteúdo; o app mostra um cartão com a proposta e os
  botões **Criar** e **Descartar**. Só grava ao tocar em Criar.
- O que a IA pode propor nesta versão: trilhas, matérias, tópicos e cartões (pergunta e resposta) — exatamente o que
  a importação de arquivo já cria.
- A IA conhece as trilhas, matérias e tópicos do usuário, para "cartões de Licitações" cair na matéria certa.

## Não objetivos (por enquanto)

- Questões de múltipla escolha. **O dono quer melhorar as questões depois**; esta versão gera cartões. O desenho deve
  deixar fácil acrescentar outro tipo de proposta mais tarde (ver "Propostas").
- Editar, apagar ou mover coisas existentes pela IA; montar a Agenda pela IA.
- Histórico de conversas na nuvem.

## Antiobjetivos (falha mesmo funcionando)

- A IA gravar qualquer coisa sem o usuário tocar em Criar.
- A chave da IA chegar ao navegador, ou o servidor atender quem não está logado.
- Um usuário ver ou mexer em dados de outro.

## Abordagens consideradas

1. **Chat + IA que propõe conteúdo por "chamada de função", gravado pelo caminho da importação** (escolhido). A IA
   devolve dados estruturados (trilhas → matérias → tópicos/cartões); o app reaproveita `importContent` (que já faz
   prévia com `dryRun`, reaproveita nomes existentes e grava num único `write`).
2. **IA gera um arquivo JSON e o usuário importa.** Nada de servidor novo além da IA, mas é mais passos e perde o
   chat.
3. **IA chamando várias ferramentas pequenas** (criar trilha, criar matéria, criar tópico…) uma a uma. Mais
   flexível, mas cada passo grava algo; a prévia única e o "Criar/Descartar" ficam difíceis.

## Como funciona (decisões)

### Servidor (Vercel)

- Uma função serverless da Vercel no próprio repositório (`api/`), único lugar com a chave da IA
  (`GEMINI_API_KEY`, variável **sem** prefixo `VITE_`, nunca no bundle).
- Cada pedido leva o **ID token do Firebase** do usuário logado (`Authorization: Bearer …`). A função confere o
  token (assinatura do Google, `aud`/`iss` = id do projeto, não expirado) e recusa com 401 se não for válido. Não
  precisa de conta de serviço: a conferência usa as chaves públicas do Firebase Auth.
- A função **não lê nem grava o banco**. Ela recebe as mensagens e o resumo das trilhas que o app manda, chama a IA e
  devolve a resposta. Quem grava é o app, com a conta do próprio usuário (as regras do Firestore continuam valendo).
- IA: **Google Gemini**, modelo Flash no plano gratuito (limite diário basta para duas pessoas). Quando o limite
  estoura, o app mostra "O assistente atingiu o limite de hoje. Tente mais tarde."
- Limites de segurança no servidor: no máximo 20 mensagens por pedido e tamanho máximo do texto; resposta em até
  ~30 s.

### Contexto que a IA recebe

- Instruções fixas (em português): quem ela é, que só **propõe** conteúdo pela função, que cartões têm pergunta curta
  e resposta objetiva, que deve usar os nomes de trilha/matéria/tópico que já existem quando o pedido se refere a
  eles, e que não inventa conteúdo jurídico duvidoso (na dúvida, diz).
- A lista das trilhas do usuário com tipo, matérias (não arquivadas) e títulos dos tópicos. Sem cartões, sem sessões.

### Propostas

- Uma função para a IA: `propor_conteudo`, com o mesmo formato de `ParsedContent` (trilhas com `name`, `type`
  `faculdade|concurso`, matérias com `name`, `topics[]`, `cards[{front, back, topic?}]`), mais um texto curto
  explicando a proposta.
- O app valida a proposta (mesmas regras da importação: nomes não vazios, tipo válido, limites de quantidade) e
  calcula o resumo com `importContent(…, { dryRun: true })`.
- O cartão da proposta mostra: trilhas/matérias novas ou existentes, quantos tópicos e cartões novos, quantos
  repetidos serão pulados, e dá para abrir a lista completa. **Criar** chama `importContent` de verdade; depois o
  cartão vira "Criado" com link para a matéria. **Descartar** fecha. Cada proposta só pode ser criada uma vez.
- O formato da resposta do servidor tem um campo `kind` ("conteudo") para, no futuro, existir outro tipo de proposta
  (ex.: questões de múltipla escolha) sem mudar o resto.

### Tela

- Rota `/assistente`, aberta por um botão no cabeçalho da tela **Hoje** (ícone de brilho). A barra de baixo continua
  com 5 itens.
- Chat de celular primeiro: balões, campo de texto embaixo com botão de enviar, "pensando…" enquanto espera.
  Primeira vez: 2–3 sugestões tocáveis ("Montar uma trilha a partir do edital", "Criar cartões de um tópico").
- Sem internet: campo desativado e aviso "O assistente precisa de internet."
- Erros do servidor viram uma mensagem em português no chat, com "Tentar de novo".

### Histórico

- A conversa fica só no aparelho (localStorage, por usuário), últimas 50 mensagens; botão **Nova conversa** limpa.
  Sair da conta apaga junto com o resto.
- Para a IA vão só as últimas 20 mensagens.

## Restrições

- Mesmas do projeto: React 19 + Vite + Tailwind ("Noite de estudo"), textos em português, gravação pelo `DataStore`.
- Plano gratuito do Firebase (sem Cloud Functions) → servidor na Vercel.
- O dono configura `GEMINI_API_KEY` na Vercel (o plano dirá onde pegar a chave). Nada de chave no repositório.
- Testes: a lógica (validação da proposta, montagem do contexto, conferência do token, tratamento de erros) com
  Vitest, IA e rede simuladas. Nenhum teste chama a IA de verdade.

## Decisões tomadas depois da revisão do desenho (chamadas minhas, não do dono)

- **Rota da função:** o `vercel.json` reescreve tudo para `/index.html`; a regra passa a excluir `/api/` para a
  função nunca devolver a página. `GEMINI_API_KEY` vale para Produção e Preview.
- **Link "Criado":** `importContent` passa a devolver também os ids das matérias criadas ou reaproveitadas
  (`subjectIds`), para o cartão linkar direto; os testes da importação ganham esse caso.
- **Criar depois de um tempo:** Criar grava com os dados do momento (a importação já pula repetidos) e o cartão mostra
  o resultado real, não a prévia. Propostas ficam no histórico; o estado "Criado" também é guardado, então não dá para
  criar duas vezes nem depois de recarregar.
- **Nome da trilha obrigatório:** toda proposta informa a trilha de cada matéria (o esquema exige). Assim, matérias com
  o mesmo nome em trilhas diferentes não se confundem.
- **Proposta inválida:** nada é gravado; o chat mostra "Não consegui montar essa proposta: <motivo>" com o botão
  "Tentar de novo". Limites por proposta: 3 trilhas, 30 matérias, 300 tópicos, 100 cartões; textos de até 300
  caracteres (nome) e 1000 (resposta de cartão). Cartão com tópico que não existe na matéria nem na proposta é aceito
  sem tópico.
- **Contexto grande:** até 400 títulos de tópicos vão para a IA; passando disso, vão só trilhas e matérias, e a IA é
  avisada de que a lista de tópicos foi cortada.
- **Texto ou proposta:** a IA escolhe (chamada de função opcional), para conversa simples funcionar. Se vierem várias
  propostas numa resposta, cada uma vira um cartão.
- **Token vencido:** o app pede um token novo ao Firebase a cada envio (`getIdToken()`, que renova sozinho); se o
  servidor ainda responder 401, o chat pede para entrar de novo. "Tentar de novo" reenvia a última mensagem do
  usuário sem duplicá-la no histórico.

## Fica a critério de quem implementa

- Biblioteca para conferir o token (ex.: `jose`) e SDK/HTTP do Gemini; versão exata do modelo Flash.
- Como rodar a função localmente durante o desenvolvimento.
- Layout exato do chat e do cartão de proposta, no estilo das telas atuais.
