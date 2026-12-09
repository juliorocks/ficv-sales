import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Avatar, AvatarEditavel, useFoto } from '../tickets/AlunoPainel'
import { AlunoCadastro } from './AlunoCadastro'

/** Foto do aluno no cabeçalho do Portal: abre o cadastro (dados, contato editável, contratos) numa janela. */
export function PortalPerfil() {
  const [aberto, setAberto] = useState(false)
  const foto = useFoto()
  const nome = useQuery({
    queryKey: ['portal-nome'], staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession()
      const id = s.session?.user.id
      return id ? ((await supabase.from('alunos').select('nome').eq('id', id).single()).data?.nome as string | undefined) ?? '' : ''
    },
  })
  const n = nome.data ?? ''
  return (
    <>
      <button onClick={() => setAberto(true)} aria-label="Meu perfil" title="Meu perfil" className="shrink-0 inline-flex items-center gap-2 rounded-full pr-1 sm:pr-3 text-xs text-[#8A8A9A] hover:text-[#F0EDE8] transition-colors">
        <span className="rounded-full ring-2 ring-transparent hover:ring-[#E9B64A] transition-shadow"><Avatar nome={n} src={foto.data} size={32} light /></span>
        <span className="hidden sm:inline">Meu perfil</span>
      </button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-8" onClick={() => setAberto(false)}>
          <div className="ava-tema portal-novo relative w-full max-w-2xl rounded-3xl bg-[var(--ava-bg)] text-[var(--ava-text)] shadow-2xl" onClick={e => e.stopPropagation()}>
            <button onClick={() => setAberto(false)} aria-label="Fechar" className="absolute right-4 top-4 z-10 rounded-full p-2 hover:bg-[var(--ava-surface)]"><X className="h-5 w-5" /></button>
            <div className="flex items-center gap-4 p-6 pb-2">
              <AvatarEditavel nome={n} src={foto.data} size={72} light />
              <div className="min-w-0 pr-8"><p className="ava-mono text-[11px] text-[var(--ava-gold)]">Meu perfil</p><p className="truncate text-xl font-extrabold">{n}</p><p className="text-xs text-[var(--ava-muted)]">Toque na câmera da foto para trocá-la.</p></div>
            </div>
            <div className="p-6 pt-3"><AlunoCadastro /></div>
          </div>
        </div>, document.body)}
    </>
  )
}
