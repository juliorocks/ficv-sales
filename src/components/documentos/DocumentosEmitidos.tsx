/** Tela "Documentos emitidos": tudo que a FICV emitiu com código de autenticidade (histórico, certificado, declarações, contrato). Busca, filtro e revogação (admin). */
import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Copy, ExternalLink, Loader2, Search, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'
import { useDebounce } from '@/hooks/use-debounce'
import { showError, showSuccess } from '@/utils/toast'
import { withTimeout } from '@/utils/withTimeout'
import { NOME_TIPO, revogarDocumento, urlVerificacao } from '@/utils/documentoAutentico'
import { CAMPO } from '../cpa/cpaUi'

type Item = { codigo: string; tipo: string; aluno_id: number | null; aluno_nome: string; curso: string | null; emitido_por: string | null; emitido_em: string; ip: string | null; revogado_em: string | null; revogado_motivo: string | null; hash: string }
const PAGINA = 50

export function DocumentosEmitidos({ onFechar, onAbrirAluno }: { onFechar: () => void; onAbrirAluno?: (id: number) => void }) {
  const { user } = useAuth()
  const admin = user?.role === 'admin'
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [tipo, setTipo] = useState('')
  const [limite, setLimite] = useState(PAGINA)
  const [revogando, setRevogando] = useState<Item | null>(null)
  const [motivo, setMotivo] = useState('')
  const qd = useDebounce(q, 350)
  const lista = useQuery({
    queryKey: ['documentos-emitidos', qd, tipo, limite], placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('documentos_emitidos_listar', { p_q: qd || null, p_tipo: tipo || null, p_limit: limite, p_offset: 0 }), 20000, 'Documentos emitidos')
      if (error) throw error
      return data as { total: number; itens: Item[] }
    },
  })
  const revogar = useMutation({
    mutationFn: async () => { await supabase.auth.getSession(); await revogarDocumento(revogando!.codigo, motivo.trim()) },
    onSuccess: () => { showSuccess('Documento revogado.'); setRevogando(null); setMotivo(''); qc.invalidateQueries({ queryKey: ['documentos-emitidos'] }) },
    onError: (e: any) => showError(e?.message ?? 'Não foi possível revogar.'),
  })
  const itens = lista.data?.itens ?? []
  const fmt = (s: string) => new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-6xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">Documentos emitidos</h3>
          <p className="text-xs text-[var(--text-muted)]">Tudo que saiu com código de autenticidade e QR. {admin ? 'Revogar faz a verificação pública mostrar que o documento não vale mais; não dá para desfazer.' : 'Só o admin revoga.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[16rem] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" /><input className={`${CAMPO} !pl-9`} placeholder="Buscar por aluno ou código" value={q} onChange={(e) => { setQ(e.target.value); setLimite(PAGINA) }} /></div>
          <select className={`${CAMPO} !w-auto`} value={tipo} onChange={(e) => { setTipo(e.target.value); setLimite(PAGINA) }}><option value="">Todos os tipos</option>{Object.entries(NOME_TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        {lista.isLoading && <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>}
        {lista.error && <p className="text-sm text-red-500">Não foi possível carregar a lista.</p>}
        {lista.data && <p className="text-xs text-[var(--text-muted)]">{lista.data.total} {lista.data.total === 1 ? 'documento' : 'documentos'}</p>}
        {lista.data && itens.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nenhum documento encontrado.</p>}
        {itens.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Emitido em</th><th className="pr-3">Documento</th><th className="pr-3">Aluno</th><th className="pr-3">Emitido por</th><th className="pr-3">IP</th><th className="pr-3">Código</th><th className="pr-3">Situação</th><th></th></tr></thead>
              <tbody>
                {itens.map((d) => (
                  <tr key={d.codigo} className="border-t border-[var(--border)] align-top text-[var(--text-main)]">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{fmt(d.emitido_em)}</td>
                    <td className="pr-3">{NOME_TIPO[d.tipo] ?? d.tipo}</td>
                    <td className="pr-3">{d.aluno_id && onAbrirAluno ? <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onAbrirAluno(d.aluno_id!)}>{d.aluno_nome}</button> : d.aluno_nome}{d.curso && <span className="block text-xs text-[var(--text-muted)]">{d.curso}</span>}</td>
                    <td className="pr-3">{d.emitido_por ?? '—'}</td>
                    <td className="pr-3 text-xs text-[var(--text-muted)]">{d.ip ?? '—'}</td>
                    <td className="pr-3 font-mono text-xs">{d.codigo}</td>
                    <td className="pr-3">{d.revogado_em ? <span className="text-red-500" title={d.revogado_motivo ?? ''}>Revogado {new Date(d.revogado_em).toLocaleDateString('pt-BR')}</span> : <span className="text-emerald-600">Válido</span>}</td>
                    <td className="whitespace-nowrap">
                      <a href={urlVerificacao(d.codigo)} target="_blank" rel="noreferrer" title="Abrir a verificação pública" className="mr-1 inline-flex rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><ExternalLink className="h-4 w-4" /></a>
                      <button type="button" title="Copiar o link de verificação" onClick={() => { navigator.clipboard?.writeText(urlVerificacao(d.codigo)); showSuccess('Link copiado.') }} className="mr-1 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><Copy className="h-4 w-4" /></button>
                      {admin && !d.revogado_em && <button type="button" title="Revogar" onClick={() => { setRevogando(d); setMotivo('') }} className="rounded-lg p-1.5 text-red-500 hover:bg-red-500/10"><Ban className="h-4 w-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {lista.data && lista.data.total > itens.length && <div className="text-center"><button type="button" onClick={() => setLimite((l) => l + PAGINA)} className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm text-[var(--text-main)] hover:bg-white/10">Mostrar mais</button></div>}
        {revogando && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setRevogando(null) }}>
            <div className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-5 shadow-2xl">
              <h4 className="font-semibold text-[var(--text-main)]">Revogar {NOME_TIPO[revogando.tipo] ?? 'documento'}?</h4>
              <p className="text-sm text-[var(--text-muted)]">{revogando.aluno_nome} · {revogando.codigo}. A verificação pública vai mostrar que ele não tem mais validade. Isso não pode ser desfeito.</p>
              <input className={CAMPO} placeholder="Motivo (opcional, aparece só para a equipe)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRevogando(null)} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-main)]">Cancelar</button>
                <button type="button" disabled={revogar.isPending} onClick={() => revogar.mutate()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{revogar.isPending ? 'Revogando…' : 'Revogar'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>, document.body)
}
