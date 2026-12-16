/** Modelos para baixar em Ajustes, com exemplos que mostram cada recurso do formato. */

export const CSV_TEMPLATE = [
  'trilha;tipo;materia;topico;frente;verso',
  'Concurso TRT;concurso;Português;Crase;;',
  'Concurso TRT;concurso;Português;Concordância verbal;;',
  'Concurso TRT;concurso;Português;Crase;Crase antes de verbo?;Nunca: "começou a estudar".',
  'Concurso TRT;concurso;Direito Constitucional;Direitos fundamentais;;',
  'Concurso TRT;concurso;Direito Constitucional;;Prazo do mandado de segurança;120 dias da ciência do ato.',
  'Faculdade – 5º semestre;faculdade;Cálculo II;Integração por partes;;',
  'Faculdade – 5º semestre;faculdade;Cálculo II;Séries;;',
].join('\r\n')

export const JSON_TEMPLATE = JSON.stringify(
  {
    trilhas: [
      {
        nome: 'Concurso TRT',
        tipo: 'concurso',
        materias: [
          {
            nome: 'Português',
            cor: '#F2A65A',
            metaSemanalHoras: 5,
            topicos: ['Crase', 'Concordância verbal'],
            cartoes: [{ frente: 'Crase antes de verbo?', verso: 'Nunca: "começou a estudar".', topico: 'Crase' }],
            questoes: [
              {
                tipo: 'multipla',
                dificuldade: 'medio',
                topico: 'Crase',
                enunciado: 'Em qual frase o acento grave está correto?',
                alternativas: ['Vou à escola.', 'Vou à pé.', 'Ele chegou à ontem.'],
                correta: 'A',
                resolucao: 'Há fusão da preposição com o artigo: ir a + a escola.',
              },
              { tipo: 'aberta', dificuldade: 'facil', enunciado: 'Quando ocorre a crase?', resposta: 'Fusão da preposição "a" com o artigo "a".' },
            ],
          },
        ],
      },
      {
        nome: 'Faculdade – 5º semestre',
        tipo: 'faculdade',
        materias: [{ nome: 'Cálculo II', topicos: ['Integração por partes', 'Séries'] }],
      },
    ],
  },
  null,
  2,
)

export function downloadText(fileName: string, text: string, type: string) {
  // BOM no CSV para o Excel abrir os acentos certos.
  const blob = new Blob([type === 'text/csv' ? '\uFEFF' + text : text], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
