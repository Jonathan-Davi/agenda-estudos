import type { SelectHTMLAttributes } from 'react'
import { Select } from '@/components/ui/Field'
import { useSubjects, useTracks } from '@/db/hooks'

interface SubjectSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  value: string
  onChange: (subjectId: string) => void
  placeholder?: string
}

/** Lista de matérias ativas agrupadas por trilha. */
export function SubjectSelect({ value, onChange, placeholder = 'Escolha a matéria', ...props }: SubjectSelectProps) {
  const tracks = useTracks()
  const subjects = useSubjects()
  return (
    <Select {...props} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {tracks?.map((t) => (
        <optgroup key={t.id} label={t.name}>
          {subjects
            ?.filter((s) => s.trackId === t.id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </optgroup>
      ))}
    </Select>
  )
}
