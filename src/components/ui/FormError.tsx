/** Mensagem de erro de um formulário; não ocupa espaço quando não há erro. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="m-0 rounded-xl bg-[#3a1d23] px-3.5 py-2.5 text-sm text-[#ff9aa8]">
      {message}
    </p>
  )
}
