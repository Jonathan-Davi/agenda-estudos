/** Ícone do app (mesmo desenho de public/favicon.svg): livro aberto dentro de um anel de progresso. */
export function AppIcon({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="116" fill="#08090C" />
      <circle cx="256" cy="256" r="184" fill="#15132B" stroke="#2A2748" strokeWidth="42" />
      <circle
        cx="256"
        cy="256"
        r="184"
        fill="none"
        stroke="#7D6FF0"
        strokeWidth="42"
        strokeLinecap="round"
        strokeDasharray="832.4 1156.1"
        transform="rotate(-90 256 256)"
      />
      <g fill="#F7F8F8" transform="translate(256 259) scale(1.14) translate(-256 -259)">
        <path d="M245 206C213 188 181 184 151 188V316C181 312 213 316 245 334Z" />
        <path d="M267 206C299 188 331 184 361 188V316C331 312 299 316 267 334Z" />
      </g>
    </svg>
  )
}
