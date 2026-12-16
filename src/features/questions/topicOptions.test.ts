import { describe, expect, it } from 'vitest'
import type { Question, Topic } from '../../db/types'
import { topicOptions } from './topicOptions'

const t = (id: string, title: string) => ({ id, title }) as Topic
const q = (topicId?: string) => ({ id: Math.random().toString(), topicId }) as Question

describe('topicOptions', () => {
  it('lista só tópicos com questões, com contagem', () => {
    const r = topicOptions([t('a', 'A'), t('b', 'B'), t('c', 'C')], [q('a'), q('c'), q('c'), q()])
    expect(r).toEqual([
      { value: 'a', label: 'A', count: 1 },
      { value: 'c', label: 'C', count: 2 },
    ])
  })
})
