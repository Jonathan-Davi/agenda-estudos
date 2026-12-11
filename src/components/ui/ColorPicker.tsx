import { Check } from 'lucide-react'

interface ColorPickerProps {
  label: string
  colors: readonly string[]
  value: string
  onChange: (color: string) => void
}

export function ColorPicker({ label, colors, value, onChange }: ColorPickerProps) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-text-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {colors.map((color) => (
          <label
            key={color}
            className="relative flex size-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text"
            style={{ background: color }}
          >
            <input
              type="radio"
              name={label}
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              className="sr-only"
              aria-label={color}
            />
            {value === color && <Check size={20} strokeWidth={3} className="text-bg" aria-hidden="true" />}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
