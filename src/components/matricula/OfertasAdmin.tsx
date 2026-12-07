import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Plus, Save, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { showError, showSuccess } from '@/utils/toast'
const toast = { success: showSuccess, error: showError }
import { Btn, CAMPO } from '../cpa/cpaUi'

type Oferta = {
  id: string; slug: string | null; nome: string; nivel: 'graduacao' | 'pos'; modalidade: string | null; turno: string | null; carga_horaria: number | null
  semestre_letivo: string | null; periodo_letivo: string | null; data_inicio: string | null; data_termino: string | null
  valor_total: number | null; num_parcelas: number | null; valor_parcela: number | null; dia_vencimento: number | null; desconto_pontualidade_pct: number | null
  min_alunos: number | null; prazo_min_alunos: string | null; prazo_restituicao_dias: number | null; vagas: number | null; ativo: boolean; conferido: boolean; origem: string
}
const COLS = 'id,slug,nome,nivel,modalidade,turno,carga_horaria,semestre_letivo,periodo_letivo,data_inicio,data_termino,valor_total,num_parcelas,valor_parcela,dia_vencimento,desconto_pontualidade_pct,min_alunos,prazo_min_alunos,prazo_restituicao_dias,vagas,ativo,conferido,origem'
const brl = (v: number | null) => v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const slugDe = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/matricula-aceite`

const faltaParaAtivar = (o: Oferta) => [
  !o.slug && 'link (slug)', o.valor_total == null && 'valor total', !o.num_parcelas && 'nº de parcelas', o.valor_parcela == null && 'valor da parcela', !o.dia_vencimento && 'dia de vencimento',
  !o.data_inicio && 'início', !o.data_termino && 'término', !o.min_alunos && 'mínimo de alunos', !o.prazo_min_alunos && 'prazo do mínimo', o.prazo_restituicao_dias == null && 'prazo de restituição',
].filter(Boolean) as string[]

function Campo({ r, children, className = '' }: { r: string; children: React.ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{r}</span>{children}</label>
}

function Editor({ o, onFechar, onSalvo }: { o: Oferta; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState<Oferta>(o)
  const [salvando, setSalvando] = useState(false)
  const txt = (k: keyof Oferta) => ({ className: CAMPO, value: (f[k] as string | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value || null }) })
  const num = (k: keyof Oferta) => ({ className: CAMPO, type: 'number' as const, step: 'any', value: (f[k] as number | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value === '' ? null : Number(e.target.value) }) })
  const dt = (k: keyof Oferta) => ({ className: CAMPO, type: 'date' as const, value: (f[k] as string | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value || null }) })
  const falta = faltaParaAtivar(f)

  const salvar = async () => {
    if (f.ativo && falta.length) { toast.error(`Para ativar, preencha: ${falta.join(', ')}.`); return }
    setSalvando(true)
    try {
      await supabase.auth.getSession()
      const { id, origem: _o, ...resto } = f
      const { data, error } = await withTimeout(supabase.from('mat_ofertas').update({ ...resto, slug: f.slug ? slugDe(f.slug) : null, atualizado_em: new Date().toISOString() }).eq('id', id).select('id'), 15000, 'Salvar oferta')
      if (error) throw error
      if (!data?.length) throw new Error('Nada foi salvo (sessão expirada?). Atualize a página e tente de novo.')
      toast.success('Oferta salva.'); onSalvo()
    } catch (e) { toast.error((e as Error).message) } finally { setSalvando(false) }
  }

  return (
    <div className="glass-card space-y-4 p-5">
      <div className="flex items-center justify-between"><h3 className="font-semibold">{o.nome || 'Nova oferta'}</h3><button onClick={onFechar} aria-label="Fechar"><X className="h-4 w-4" /></button></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo r="Nome (curso/turma)" className="sm:col-span-2"><input {...txt('nome')} /></Campo>
        <Campo r="Link (slug)"><input {...txt('slug')} placeholder="ex.: teologia-ead-2027-1" /></Campo>
        <Campo r="Nível"><select className={CAMPO} value={f.nivel} onChange={e => setF({ ...f, nivel: e.target.value as Oferta['nivel'] })}><option value="graduacao">Graduação</option><option value="pos">Pós-graduação</option></select></Campo>
        <Campo r="Modalidade"><select className={CAMPO} value={f.modalidade ?? ''} onChange={e => setF({ ...f, modalidade: e.target.value || null })}><option value="">—</option><option value="presencial">Presencial</option><option value="semipresencial">Semipresencial</option><option value="ead">EaD</option></select></Campo>
        <Campo r="Turno"><input {...txt('turno')} /></Campo>
        <Campo r="Carga horária (h)"><input {...num('carga_horaria')} /></Campo>
        <Campo r="Semestre letivo"><input {...txt('semestre_letivo')} placeholder="2027.1" /></Campo>
        <Campo r="Período letivo"><input {...txt('periodo_letivo')} placeholder="P1" /></Campo>
        <Campo r="Início das aulas"><input {...dt('data_inicio')} /></Campo>
        <Campo r="Término"><input {...dt('data_termino')} /></Campo>
        <Campo r="Vagas"><input {...num('vagas')} /></Campo>
      </div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Valores (entram no contrato, com valor por extenso)</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <Campo r="Valor total (R$)"><input {...num('valor_total')} /></Campo>
        <Campo r="Nº de parcelas"><input {...num('num_parcelas')} /></Campo>
        <Campo r="Valor da parcela (R$)">
          <div className="flex gap-2"><input {...num('valor_parcela')} />
            <button type="button" title="Calcular total ÷ parcelas" className="btn-pill px-3 text-xs" onClick={() => f.valor_total && f.num_parcelas && setF({ ...f, valor_parcela: Math.round((f.valor_total / f.num_parcelas) * 100) / 100 })}>÷</button></div>
        </Campo>
        <Campo r="Dia do vencimento (1–28)"><input {...num('dia_vencimento')} /></Campo>
        <Campo r="Desconto de pontualidade (%)"><input {...num('desconto_pontualidade_pct')} /></Campo>
        <Campo r="Mínimo de alunos (cláusula 7ª)"><input {...num('min_alunos')} /></Campo>
        <Campo r="Prazo para o mínimo"><input {...dt('prazo_min_alunos')} /></Campo>
        <Campo r="Prazo de restituição (dias)"><input {...num('prazo_restituicao_dias')} /></Campo>
      </div>
      <div className="flex flex-wrap items-center gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.conferido} onChange={e => setF({ ...f, conferido: e.target.checked })} /> Valores conferidos</label>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={f.ativo} onChange={e => setF({ ...f, ativo: e.target.checked })} /> Matrícula aberta (link público ativo)</label>
      </div>
      {f.ativo && falta.length > 0 && <p className="rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-600">Falta para abrir: {falta.join(', ')}.</p>}
      <div className="flex justify-end gap-2"><Btn variant="outline" onClick={onFechar}>Cancelar</Btn><Btn onClick={salvar} disabled={salvando}><Save className="mr-1.5 inline h-4 w-4" />Salvar</Btn></div>
    </div>
  )
}

function Matriculas() {
  const q = useQuery({
    queryKey: ['mat-matriculas-admin'],
    queryFn: async () => {
      const [{ data: ms }, { data: acs }] = await Promise.all([
        withTimeout(supabase.from('mat_matriculas').select('id,numero,status,aluno,criado_em,condicoes').order('criado_em', { ascending: false }).limit(300), 15000, 'Matrículas'),
        withTimeout(supabase.from('contrato_aceites').select('matricula_id,aceito_em,ip,pdf_path'), 15000, 'Aceites'),
      ])
      return (ms ?? []).map((m: any) => ({ ...m, aceite: (acs ?? []).find((a: any) => a.matricula_id === m.id) }))
    },
  })
  const baixar = async (id: string, numero: number) => {
    const { data: { session } } = await supabase.auth.getSession()
    const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string
    const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${session?.access_token ?? anon}` }, body: JSON.stringify({ action: 'pdf', matricula_id: id }) })
    if (!r.ok) { toast.error('PDF indisponível.'); return }
    const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = `contrato-${numero}.pdf`; a.click()
  }
  const ROT: Record<string, string> = { aguardando_aceite: 'Aguardando aceite', aguardando_pagamento: 'Aguardando pagamento', ativa: 'Ativa', cancelada: 'Cancelada', expirada: 'Expirada' }
  return (
    <div className="glass-card overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="p-3">Nº</th><th>Aluno</th><th>Curso</th><th>Situação</th><th>Aceite</th><th></th></tr></thead>
        <tbody>
          {(q.data ?? []).map((m: any) => (
            <tr key={m.id} className="border-t border-[var(--border-subtle)]">
              <td className="p-3 tabular-nums">{m.numero}</td><td>{m.aluno?.nome}</td><td>{m.condicoes?.oferta?.curso}</td><td>{ROT[m.status] ?? m.status}</td>
              <td className="text-xs">{m.aceite ? `${new Date(m.aceite.aceito_em).toLocaleString('pt-BR')} · ${m.aceite.ip || 'sem IP'}` : '—'}</td>
              <td>{m.aceite?.pdf_path && <button className="p-2" title="Baixar PDF" onClick={() => baixar(m.id, m.numero)}><Download className="h-4 w-4" /></button>}</td>
            </tr>
          ))}
          {!q.isLoading && !q.data?.length && <tr><td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">Nenhuma matrícula ainda.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

export function OfertasAdmin() {
  const qc = useQueryClient()
  const [sub, setSub] = useState<'ofertas' | 'matriculas'>('ofertas')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'todas' | 'abertas' | 'pendentes'>('todas')
  const [edit, setEdit] = useState<Oferta | null>(null)
  const q = useQuery({
    queryKey: ['mat-ofertas-admin'],
    queryFn: async () => { const { data, error } = await withTimeout(supabase.from('mat_ofertas').select(COLS).order('nome').limit(500), 15000, 'Ofertas'); if (error) throw error; return (data ?? []) as Oferta[] },
  })
  const lista = useMemo(() => (q.data ?? []).filter(o => {
    if (busca && !o.nome.toLowerCase().includes(busca.toLowerCase())) return false
    if (filtro === 'abertas') return o.ativo
    if (filtro === 'pendentes') return !o.ativo && faltaParaAtivar(o).length > 0
    return true
  }), [q.data, busca, filtro])
  const nova = async () => {
    await supabase.auth.getSession()
    const { data, error } = await supabase.from('mat_ofertas').insert({ nome: 'Nova oferta', nivel: 'graduacao', origem: 'manual' }).select(COLS).single()
    if (error) { toast.error(error.message); return }
    qc.invalidateQueries({ queryKey: ['mat-ofertas-admin'] }); setEdit(data as Oferta)
  }
  const link = (o: Oferta) => `${window.location.origin}/matricula/${o.slug}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([['ofertas', 'Ofertas de matrícula'], ['matriculas', 'Matrículas realizadas']] as const).map(([k, t]) => <button key={k} onClick={() => setSub(k)} className={`rounded-full px-4 py-1.5 text-sm ${sub === k ? 'bg-[var(--text-main)] text-[var(--bg-main)]' : 'btn-pill'}`}>{t}</button>)}
        {sub === 'ofertas' && <Btn className="ml-auto" onClick={nova}><Plus className="mr-1 inline h-4 w-4" />Nova oferta</Btn>}
      </div>
      {sub === 'matriculas' ? <Matriculas /> : edit ? (
        <Editor key={edit.id} o={edit} onFechar={() => setEdit(null)} onSalvo={() => { qc.invalidateQueries({ queryKey: ['mat-ofertas-admin'] }); setEdit(null) }} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <input className={CAMPO + ' !w-64'} placeholder="Buscar oferta…" value={busca} onChange={e => setBusca(e.target.value)} />
            {([['todas', 'Todas'], ['abertas', 'Abertas'], ['pendentes', 'A preencher']] as const).map(([k, t]) => <button key={k} onClick={() => setFiltro(k)} className={`rounded-full px-3 py-1.5 text-xs ${filtro === k ? 'bg-[var(--text-main)] text-[var(--bg-main)]' : 'btn-pill'}`}>{t}</button>)}
          </div>
          <div className="glass-card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="p-3">Oferta</th><th>Semestre</th><th>Total</th><th>Parcelas</th><th>Venc.</th><th>Situação</th><th></th></tr></thead>
              <tbody>
                {lista.map(o => (
                  <tr key={o.id} className="cursor-pointer border-t border-[var(--border-subtle)] hover:bg-[var(--bg-card-hover)]" onClick={() => setEdit(o)}>
                    <td className="p-3">{o.nome}<span className="ml-2 text-[10px] text-[var(--text-muted)]">{o.origem === 'sponte' && !o.conferido ? 'sugerido do Sponte' : ''}</span></td>
                    <td>{o.semestre_letivo ?? '—'}</td><td>{brl(o.valor_total)}</td><td>{o.num_parcelas ? `${o.num_parcelas}x ${brl(o.valor_parcela)}` : '—'}</td><td>{o.dia_vencimento ?? '—'}</td>
                    <td>{o.ativo ? <span className="text-emerald-500">Aberta</span> : faltaParaAtivar(o).length ? <span className="text-[var(--text-muted)]">A preencher</span> : <span className="text-amber-500">Pronta (fechada)</span>}</td>
                    <td onClick={e => e.stopPropagation()}>{o.ativo && o.slug && <button className="p-2" title="Copiar link" onClick={() => { navigator.clipboard?.writeText(link(o)); toast.success('Link copiado.') }}><Copy className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
                {!q.isLoading && !lista.length && <tr><td colSpan={7} className="p-6 text-center text-[var(--text-muted)]">Nenhuma oferta.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
