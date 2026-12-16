import { describe, expect, it } from 'vitest'
import { validateProposal } from './proposal'

const minimal = (over: Record<string, unknown> = {}) => ({
  tracks: [{ name: ' TRT ', type: 'concurso', subjects: [{ name: ' Português ', ...over }] }],
})

describe('validateProposal', () => {
  it('aceita a proposta mínima e apara os espaços', () => {
    const r = validateProposal(minimal({ topics: [' Crase '], cards: [{ front: ' P? ', back: ' R ', topic: ' Crase ' }] }))
    expect(r).toEqual({
      ok: true,
      content: {
        tracks: [
          {
            name: 'TRT',
            type: 'concurso',
            subjects: [{ name: 'Português', topics: ['Crase'], cards: [{ front: 'P?', back: 'R', topic: 'Crase' }], questions: [] }],
          },
        ],
        warnings: [],
      },
    })
  })

  it('recusa tipo inválido ou ausente citando a trilha', () => {
    const r = validateProposal({ tracks: [{ name: 'Minha trilha', type: 'outro', subjects: [{ name: 'A' }] }] })
    expect(r).toMatchObject({ ok: false })
    expect(!r.ok && r.reason).toContain('Minha trilha')
    expect(validateProposal({ tracks: [{ name: 'X', subjects: [{ name: 'A' }] }] }).ok).toBe(false)
  })

  it('recusa matéria sem nome', () => {
    const r = validateProposal({ tracks: [{ name: 'X', type: 'faculdade', subjects: [{ name: '  ' }] }] })
    expect(r).toEqual({ ok: false, reason: 'matéria sem nome' })
  })

  it('recusa quando passa dos limites', () => {
    const cards = Array.from({ length: 101 }, (_, i) => ({ front: `p${i}`, back: 'r' }))
    expect(validateProposal(minimal({ cards }))).toEqual({ ok: false, reason: 'mais de 100 cartões' })
    const topics = Array.from({ length: 301 }, (_, i) => `t${i}`)
    expect(validateProposal(minimal({ topics }))).toEqual({ ok: false, reason: 'mais de 300 tópicos' })
    const subjects = Array.from({ length: 31 }, (_, i) => ({ name: `m${i}` }))
    expect(validateProposal({ tracks: [{ name: 'X', type: 'faculdade', subjects }] })).toEqual({
      ok: false,
      reason: 'mais de 30 matérias',
    })
    const tracks = Array.from({ length: 4 }, (_, i) => ({ name: `t${i}`, type: 'faculdade', subjects: [{ name: 'A' }] }))
    expect(validateProposal({ tracks })).toEqual({ ok: false, reason: 'mais de 3 trilhas' })
    expect(validateProposal(minimal({ name: 'x'.repeat(301) })).ok).toBe(false)
    const long = validateProposal(minimal({ cards: [{ front: 'x'.repeat(301), back: 'r' }] }))
    expect(long.ok).toBe(false)
    expect(validateProposal(minimal({ cards: [{ front: 'p', back: 'r'.repeat(1001) }] })).ok).toBe(false)
  })

  it('descarta cartão sem pergunta ou resposta com aviso', () => {
    const r = validateProposal(minimal({ cards: [{ front: 'P?', back: ' ' }, { front: 'A', back: 'B' }] }))
    expect(r.ok && r.content.tracks[0].subjects[0].cards).toEqual([{ front: 'A', back: 'B' }])
    expect(r.ok && r.content.warnings).toHaveLength(1)
    expect(r.ok && r.content.warnings[0]).toContain('Português')
  })

  it('trata entrada que não é proposta como vazia', () => {
    for (const raw of [null, 'oi', 42, {}, { tracks: [] }]) {
      expect(validateProposal(raw)).toEqual({ ok: false, reason: 'proposta vazia' })
    }
  })
})
