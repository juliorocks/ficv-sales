import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A barra de busca/filtros de cada aba do Acadêmico é desenhada na MESMA linha das abas (à direita), num espaço reservado pelo cabeçalho. */
export const SlotBarra = createContext<HTMLElement | null>(null)
export function Barra({ children }: { children: ReactNode }) {
  const slot = useContext(SlotBarra)
  if (!slot) return null
  return createPortal(<div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-[var(--bg-card)] px-2.5 py-1.5 ring-1 ring-[var(--border)]">{children}</div>, slot)
}
