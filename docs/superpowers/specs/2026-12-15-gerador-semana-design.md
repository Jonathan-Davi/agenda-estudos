# Gerador automático da semana — desenho

**Data:** 2026-12-15 · **Status:** aprovado pelo dono na conversa ("São quase sempre os mesmos, pode seguir assim")

## Para quê

Hoje cada bloco de estudo é criado à mão na Agenda. O dono quer cadastrar as matérias, dizer uma vez quando pode
estudar e deixar o app espalhar as matérias pela semana. Os horários livres são quase sempre os mesmos toda semana.
Mais tarde, a IA (Gemini) vai usar este mesmo gerador como base.

## Objetivos

- Cadastrar uma vez, em Ajustes, os horários livres de cada dia da semana.
- Na Agenda, um botão **Gerar semana** monta os blocos da semana exibida, mostra uma prévia e só grava quando o
  usuário toca em **Aplicar**.
- O tempo de cada matéria segue a **meta semanal** que ela já tem; matérias com prova mais perto e mais tópicos
  pendentes ganham prioridade quando o tempo não dá para todas.
- Cada bloco já vem com o próximo tópico pendente da matéria.

## Não objetivos

- Sem IA nesta etapa.
- Sem horários diferentes por semana (só o padrão semanal; exceções o usuário ajusta à mão na Agenda depois).
- Sem mexer em revisões ou cartões (continuam na tela Hoje como hoje).

## Antiobjetivos (seria falha mesmo funcionando)

- Apagar ou mover blocos que o usuário criou.
- Gravar algo sem o usuário ver a prévia e aceitar.
- Criar blocos em dias que já passaram.

## Abordagem

Considerei três caminhos:

1. **Padrão semanal + gerar sob demanda com prévia** (escolhido). Simples de entender, o usuário controla quando gera
   e vê antes de gravar.
2. **Gerar sozinho toda semana.** Menos toques, mas grava sem o usuário olhar e se perde quando a semana foge do padrão.
3. **Repetir os blocos da semana anterior.** Já existe algo parecido ("repetir por N semanas" no bloco), mas não
   acompanha metas nem tópicos.

## Como funciona (decisões)

### Horários livres

- Ficam em `users/{uid}.settings.availability`, na nuvem, valendo nos dois aparelhos da pessoa:
  `Record<0..6, { start: 'HH:mm'; end: 'HH:mm' }[]>` (0 = segunda). Vários intervalos por dia.
- Tela nova em Ajustes, seção **Horários para estudar**: para cada dia, lista de intervalos com adicionar/remover.
- Sem nenhum horário cadastrado, o botão Gerar semana leva para essa seção.

### Gerar a semana (algoritmo, função pura e testada)

Entrada: semana exibida, horários livres, blocos já existentes na semana, matérias não arquivadas com suas metas,
trilhas (data de prova), prazos, tópicos. Saída: lista de blocos propostos.

1. **Espaços:** para cada dia da semana a partir de hoje (dias passados ficam de fora; em hoje, só a partir da próxima
   meia hora), pegar os intervalos livres e tirar o que já está ocupado por blocos existentes.
2. **Fatiar:** cada espaço vira blocos de **50 min com 10 min de pausa** entre eles. Sobra de pelo menos 25 min vira
   um bloco menor; sobra menor é descartada.
3. **Quanto falta por matéria:** meta semanal menos os minutos já planejados na semana (inclusive blocos feitos à mão).
   Matérias sem meta (0) só entram se sobrar tempo depois das que têm meta, divididas por igual. Matéria sem tópico
   pendente continua entrando (bloco sem tópico).
4. **Distribuir:** em ordem cronológica, cada bloco vai para a matéria com maior prioridade:
   `prioridade = (falta / meta) × urgência`, onde urgência = 2 se a trilha tem prova ou a matéria tem prazo
   (prova/simulado) nos próximos 30 dias, 1,5 se em até 60, senão 1. Desempate: mais tópicos pendentes, depois nome.
   Evitar a mesma matéria duas vezes seguidas no mesmo dia quando houver outra com falta.
5. **Tópico:** cada bloco de uma matéria pega o próximo tópico pendente na ordem (primeiro "estudando", depois
   "a estudar"), avançando um tópico por bloco; quando acabarem, o bloco fica sem tópico.
6. Para quando acabarem os espaços ou todas as metas forem atendidas (sem metas: até acabarem os espaços).

### Prévia e aplicar

- Tela/diálogo **Prévia da semana** por dia: cada bloco proposto com horário, matéria (cor) e tópico; dá para tirar um
  bloco e trocar a matéria dele. Mostra o total por matéria contra a meta.
- **Aplicar** grava todos os blocos propostos de uma vez (um `write` com vários `set`, ids novos). Nada existente é
  alterado. **Cancelar** descarta.
- Gerar de novo na mesma semana só preenche o espaço que sobrou (os blocos aplicados antes já contam como ocupados).

## Restrições

- Mesmas do projeto: Firestore pelo `DataStore`, sem esperar o servidor, funciona offline; textos em português no
  estilo "Noite de estudo"; reaproveitar componentes de UI existentes.
- Algoritmo determinístico (mesma entrada, mesma saída) para dar para testar.

## Fica a critério de quem implementa

- Layout exato da prévia e da seção de horários (seguindo o estilo das telas atuais, tela de celular primeiro).
- Onde o botão fica no cabeçalho da Agenda.
