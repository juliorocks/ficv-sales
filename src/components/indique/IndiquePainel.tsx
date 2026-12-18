import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Gift, Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withTimeout } from '../../utils/withTimeout'
import { showError, showSuccess } from '../../utils/toast'

type Row = {
  id: number; indicador_nome: string; indicador_cpf: string | null; indicador_curso: string | null; nome: string; telefone: string; curso_interesse: string | null
  origem: string; lead_id: number | null; lead_ja_existia: boolean; status: 'indicado' | 'matriculado' | 'pago' | 'cancelada'; automatico: boolean; matriculado_em: string | null; pago_em: string | null; desconto_aplicado_em: string | null; criado_em: string
  etapa?: number | null
}
const ETAPA_MATRICULADO = 6
const dt = (d: string) => new Date(d).toLocaleDateString('pt-BR')
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Equipe: acompanha as indicações, confirma o pagamento do indicado e marca o desconto aplicado. */
export function IndiquePainel({ podeEditar = false }: { podeEditar?: boolean }) {
  const qc = useQueryClient()
  const [filtro, setFiltro] = useState<'todas' | Row['status']>('todas')
  const [busca, setBusca] = useState('')
  const q = useQuery<{ rows: Row[]; valor: number; limite: number }>({
    queryKey: ['indique-admin'],
    queryFn: async () => {
      const [{ data: rows, error }, { data: cfg }] = await Promise.all([
        withTimeout(supabase.from('ind_indicacoes').select('*').order('criado_em', { ascending: false }).limit(2000), 20000, 'indicacoes'),
        supabase.from('ind_config').select('valor_desconto,max_indicacoes').eq('id', 1).maybeSingle(),
      ])
      if (error) throw error
      const ids = (rows ?? []).map((r: any) => r.lead_id).filter(Boolean)
      const et: Record<number, number> = {}
      for (let i = 0; i < ids.length; i += 200) {
        const { data: ls } = await supabase.from('leads').select('id,stage_id').in('id', ids.slice(i, i + 200))
        for (const l of ls ?? []) et[l.id] = l.stage_id
      }
      return { rows: (rows ?? []).map((r: any) => ({ ...r, etapa: r.lead_id ? et[r.lead_id] ?? null : null })), valor: Number(cfg?.valor_desconto ?? 100), limite: cfg?.max_indicacoes ?? 4 }
    },
    staleTime: 30_000,
  })

  const resumo = useMemo(() => {
    const por = new Map<string, { nome: string; cpf: string | null; curso: string | null; pagas: number; aplicadas: number }>()
    for (const r of q.data?.rows ?? []) {
      const k = r.indicador_cpf ?? r.indicador_nome
      const x = por.get(k) ?? { nome: r.indicador_nome, cpf: r.indicador_cpf, curso: r.indicador_curso, pagas: 0, aplicadas: 0 }
      if (r.status === 'pago') { x.pagas++; if (r.desconto_aplicado_em) x.aplicadas++ }
      por.set(k, x)
    }
    return [...por.values()].filter((x) => x.pagas > 0).sort((a, b) => b.pagas - a.pagas)
  }, [q.data])

  async function atualizar(id: number, campos: Record<string, unknown>) {
    try {
      await supabase.auth.getSession()
      const { data, error } = await withTimeout(supabase.from('ind_indicacoes').update(campos).eq('id', id).select('id'), 15000, 'atualizar')
      if (error || !data?.length) throw new Error(error?.message || 'Sem permissão para alterar.')
      qc.invalidateQueries({ queryKey: ['indique-admin'] })
      showSuccess('Atualizado.')
    } catch (e) { showError((e as Error).message) }
  }

  const efetivo = (r: Row): Row['status'] => (r.status === 'indicado' && r.etapa === ETAPA_MATRICULADO ? 'matriculado' : r.status)
  const rows = (q.data?.rows ?? []).filter((r) => (filtro === 'todas' || efetivo(r) === filtro)
    && (!busca || `${r.nome} ${r.indicador_nome} ${r.telefone}`.toLowerCase().includes(busca.toLowerCase())))
  const cont = (s: Row['status']) => (q.data?.rows ?? []).filter((r) => efetivo(r) === s).length

  return (
    <div className="space-y-4 p-1">
      <div><h1 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2"><Gift className="w-5 h-5" /> Indique e Ganhe</h1>
        <p className="text-sm text-[var(--text-muted)]">Indicações dos alunos de graduação. A situação (matriculado e pago) vem sozinha do Sponte, a cada hora: matrícula de graduação criada depois da indicação e parcela de matrícula quitada. {podeEditar ? 'O admin pode corrigir à mão. ' : ''}Desconto de {brl(q.data?.valor ?? 100)} (até {q.data?.limite ?? 4} por aluno); marque quando for aplicado na mensalidade.</p></div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {([['Indicadas', q.data?.rows.length ?? 0], ['Matriculadas', cont('matriculado')], ['Pagas', cont('pago')], ['Descontos a aplicar', (q.data?.rows ?? []).filter((r) => r.status === 'pago' && !r.desconto_aplicado_em).length]] as const).map(([t, v]) => (
          <div key={t} className="glass-card p-3"><p className="text-xs text-[var(--text-muted)]">{t}</p><p className="text-2xl font-bold text-[var(--text-main)]">{v}</p></div>
        ))}
      </div>

      {resumo.length > 0 && (
        <div className="glass-card p-4">
          <p className="text-sm font-semibold text-[var(--text-main)] mb-2">Alunos com desconto garantido</p>
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-[var(--text-muted)]"><th className="py-1">Aluno</th><th>Curso</th><th>Matrículas pagas</th><th>Desconto total</th><th>Já aplicado</th></tr></thead>
            <tbody>{resumo.map((x) => { const n = Math.min(x.pagas, q.data!.limite); return (
              <tr key={x.cpf ?? x.nome} className="border-t border-[var(--border)] text-[var(--text-main)]"><td className="py-1.5">{x.nome}</td><td>{x.curso ?? '—'}</td><td>{x.pagas}{x.pagas > q.data!.limite ? ` (conta ${q.data!.limite})` : ''}</td><td className="font-semibold">{brl(n * q.data!.valor)}</td><td>{x.aplicadas}/{x.pagas}</td></tr>) })}</tbody></table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['todas', 'indicado', 'matriculado', 'pago', 'cancelada'] as const).map((s) => (
          <button key={s} onClick={() => setFiltro(s)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filtro === s ? 'bg-[var(--primary)] text-white' : 'border border-[var(--border)] text-[var(--text-muted)]'}`}>{s === 'todas' ? 'Todas' : s[0].toUpperCase() + s.slice(1)}</button>
        ))}
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou telefone" className="ml-auto rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm" />
      </div>

      {q.isLoading ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-[var(--text-muted)]"><th className="p-2">Indicado</th><th>Curso</th><th>Quem indicou</th><th>Data</th><th>Situação</th><th>Desconto</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[var(--border)] text-[var(--text-main)] align-top">
                  <td className="p-2"><b>{r.nome}</b><br /><span className="text-xs text-[var(--text-muted)]">{r.telefone}{r.origem === 'link' ? ' · pelo link' : ''}{r.lead_ja_existia ? ' · lead já existia' : ''}</span></td>
                  <td>{r.curso_interesse ?? '—'}</td>
                  <td>{r.indicador_nome}<br /><span className="text-xs text-[var(--text-muted)]">{r.indicador_curso}</span></td>
                  <td>{dt(r.criado_em)}</td>
                  <td>
                    <select disabled={!podeEditar} value={r.status} onChange={(e) => atualizar(r.id, { status: e.target.value, automatico: false, ...(e.target.value !== 'pago' ? { desconto_aplicado_em: null } : {}) })} className="rounded border border-[var(--border)] px-2 py-1 text-xs">
                      <option value="indicado">Indicado</option><option value="matriculado">Matriculado</option><option value="pago">Pagou</option><option value="cancelada">Cancelada</option>
                    </select>
                    {efetivo(r) === 'matriculado' && r.status === 'indicado' && <p className="text-[11px] text-amber-600 mt-1">no Kanban: Matriculado</p>}
                    {r.automatico && <p className="text-[11px] text-emerald-600 mt-1">automático{r.pago_em ? ` · pagou ${dt(r.pago_em + 'T12:00:00')}` : r.matriculado_em ? ` · matrícula ${dt(r.matriculado_em + 'T12:00:00')}` : ''}</p>}
                  </td>
                  <td>{r.status === 'pago' ? (r.desconto_aplicado_em
                    ? <button disabled={!podeEditar} onClick={() => atualizar(r.id, { desconto_aplicado_em: null })} className="text-xs text-emerald-600 underline">Aplicado em {dt(r.desconto_aplicado_em)}</button>
                    : !podeEditar ? <span className="text-xs text-[var(--text-muted)]">A aplicar</span> : <button onClick={() => atualizar(r.id, { desconto_aplicado_em: new Date().toISOString() })} className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">Marcar aplicado</button>) : '—'}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-xs text-[var(--text-muted)]">Nenhuma indicação.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
