import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing, Check, Copy, Download, MessageCircle, Plus, Save, X, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { showError, showSuccess } from '@/utils/toast'
const toast = { success: showSuccess, error: showError }
import { Btn, CAMPO } from '../cpa/cpaUi'

type Oferta = {
  id: string; slug: string | null; nome: string; nivel: 'graduacao' | 'pos'; modalidade: string | null; turno: string | null; carga_horaria: number | null
  semestre_letivo: string | null; periodo_letivo: string | null; data_inicio: string | null; data_termino: string | null
  valor_total: number | null; num_parcelas: number | null; valor_parcela: number | null; dia_vencimento: number | null; desconto_pontualidade_pct: number | null
  min_alunos: number | null; prazo_min_alunos: string | null; prazo_restituicao_dias: number | null; vagas: number | null; ativo: boolean; exige_ingresso?: boolean; conferido: boolean; origem: string
  plano_id: number | null; programa_id: number | null; valor_matricula: number | null
}
type PlanoOpc = { id: number; descricao: string; programa_id: number; dados: any; curso: string }
/** mesma conta da função ac_plano_valores do banco (mensalidade do plano) */
function valoresDoPlano(p: PlanoOpc) {
  const m = p.dados?.mensalidade ?? {}, q = Number(m.n_parcelas) || null, v = m.valor == null ? null : Number(m.valor)
  return { num_parcelas: q, valor_parcela: v, valor_total: q && v != null ? Math.round((q * v - (Number(m.abatimento) || 0)) * 100) / 100 : null, desconto_pontualidade_pct: p.dados?.pontualidade_pct == null || p.dados.pontualidade_pct === '' ? null : Number(p.dados.pontualidade_pct), valor_matricula: (() => { const x = p.dados?.matricula ?? {}, q = Number(x.n_parcelas) || 0, w = x.valor == null || x.valor === '' ? null : Number(x.valor); return q > 0 && w != null ? Math.round((q * w - (Number(x.abatimento) || 0)) * 100) / 100 : null })(), dia_vencimento: m.data_inicial ? Math.min(28, Number(String(m.data_inicial).slice(8, 10))) : null }
}
const COLS = 'id,slug,nome,nivel,modalidade,turno,carga_horaria,semestre_letivo,periodo_letivo,data_inicio,data_termino,valor_total,num_parcelas,valor_parcela,dia_vencimento,desconto_pontualidade_pct,min_alunos,prazo_min_alunos,prazo_restituicao_dias,vagas,ativo,conferido,origem,plano_id,programa_id,valor_matricula,exige_ingresso'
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
  const planosQ = useQuery({
    queryKey: ['mat-planos-opcoes'],
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.from('ac_programa_planos').select('id,descricao,programa_id,dados,ac_programas(nome)').eq('ativo', true).order('descricao'), 15000, 'Planos')
      if (error) throw error
      return (data ?? []).map((x: any) => ({ id: x.id, descricao: x.descricao, programa_id: x.programa_id, dados: x.dados, curso: x.ac_programas?.nome ?? '' })) as PlanoOpc[]
    },
  })
  const planos = planosQ.data ?? []
  const planoAtual = planos.find(p => p.id === f.plano_id)
  const doPlano = f.plano_id != null
  const escolherPlano = (v: string) => {
    if (!v) { setF({ ...f, plano_id: null, valor_matricula: null }); return }
    const p = planos.find(x => x.id === Number(v)); if (!p) return
    const val = valoresDoPlano(p)
    setF({ ...f, plano_id: p.id, programa_id: p.programa_id, valor_total: val.valor_total ?? f.valor_total, num_parcelas: val.num_parcelas ?? f.num_parcelas, valor_parcela: val.valor_parcela ?? f.valor_parcela, dia_vencimento: val.dia_vencimento ?? f.dia_vencimento, valor_matricula: val.valor_matricula, desconto_pontualidade_pct: val.desconto_pontualidade_pct ?? f.desconto_pontualidade_pct })
  }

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
        <Campo r="Nível"><select className={CAMPO} value={f.nivel} onChange={e => { const n = e.target.value as Oferta['nivel']; setF({ ...f, nivel: n, exige_ingresso: n === 'graduacao' ? f.exige_ingresso : false }) }}><option value="graduacao">Graduação</option><option value="pos">Pós-graduação</option></select></Campo>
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
      <div className="rounded-xl bg-[var(--bg-card-hover)] p-3">
        <Campo r="Plano financeiro do curso">
          <select className={CAMPO} value={f.plano_id ?? ''} onChange={e => escolherPlano(e.target.value)}>
            <option value="">Sem plano (valores digitados à mão)</option>
            {[...planos].sort((a, b) => (a.programa_id === f.programa_id ? -1 : 0) - (b.programa_id === f.programa_id ? -1 : 0) || a.curso.localeCompare(b.curso)).map(p => <option key={p.id} value={p.id}>{p.curso ? `${p.curso} · ` : ''}{p.descricao}</option>)}
          </select>
        </Campo>
        <p className="mt-2 text-xs text-[var(--text-muted)]">{doPlano
          ? `${f.valor_matricula ? `Matrícula: ${brl(f.valor_matricula)}, cobrada à parte no checkout (o semestre/curso todo a inclui). ` : 'O plano não tem valor de matrícula: a 1ª parcela faz o papel dela. '}Valor total, parcelas, valor da parcela e vencimento vêm da mensalidade do plano${planoAtual ? ` "${planoAtual.descricao}"` : ''} e acompanham o plano quando ele mudar (Acadêmico > Cursos > Financeiro). Matrículas já feitas não mudam.`
          : 'Cadastre os planos no curso (Acadêmico > Cursos > Financeiro) e escolha um aqui para preencher os valores sozinho.'}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Campo r="Valor total (R$)"><input {...num('valor_total')} disabled={doPlano} /></Campo>
        <Campo r="Nº de parcelas"><input {...num('num_parcelas')} disabled={doPlano} /></Campo>
        <Campo r="Valor da parcela (R$)">
          <div className="flex gap-2"><input {...num('valor_parcela')} disabled={doPlano} />
            <button type="button" title="Calcular total ÷ parcelas" className="btn-pill px-3 text-xs" onClick={() => f.valor_total && f.num_parcelas && setF({ ...f, valor_parcela: Math.round((f.valor_total / f.num_parcelas) * 100) / 100 })}>÷</button></div>
        </Campo>
        <Campo r="Dia do vencimento (1–28)"><input {...num('dia_vencimento')} disabled={doPlano} /></Campo>
        <Campo r="Desconto de pontualidade (%)"><input {...num('desconto_pontualidade_pct')} disabled={doPlano && planoAtual?.dados?.pontualidade_pct != null && planoAtual.dados.pontualidade_pct !== ''} /></Campo>
        <Campo r="Mínimo de alunos (cláusula 7ª)"><input {...num('min_alunos')} /></Campo>
        <Campo r="Prazo para o mínimo"><input {...dt('prazo_min_alunos')} /></Campo>
        <Campo r="Prazo de restituição (dias)"><input {...num('prazo_restituicao_dias')} /></Campo>
      </div>
      <div className="flex flex-wrap items-center gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.conferido} onChange={e => setF({ ...f, conferido: e.target.checked })} /> Valores conferidos</label>
        {f.nivel === 'graduacao' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.exige_ingresso} onChange={e => setF({ ...f, exige_ingresso: e.target.checked })} /> Exige aprovação no processo seletivo (ENEM ou redação) antes da matrícula (só graduação)</label>}
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={f.ativo} onChange={e => setF({ ...f, ativo: e.target.checked })} /> Matrícula aberta (link público ativo)</label>
      </div>
      {f.ativo && falta.length > 0 && <p className="rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-600">Falta para abrir: {falta.join(', ')}.</p>}
      <div className="flex justify-end gap-2"><Btn variant="outline" onClick={onFechar}>Cancelar</Btn><Btn onClick={salvar} disabled={salvando}><Save className="mr-1.5 inline h-4 w-4" />Salvar</Btn></div>
    </div>
  )
}

async function admin(body: Record<string, unknown>) {
  await supabase.auth.getSession()
  const { data, error } = await supabase.functions.invoke('matricula-admin', { body })
  if (error) { const ctx = await (error as any).context?.json?.().catch(() => null); throw new Error(ctx?.error ?? 'Não foi possível agora.') }
  if (data?.error) throw new Error(data.error)
  return data
}
const ha = (iso: string) => { const h = (Date.now() - new Date(iso).getTime()) / 3600_000; return h < 1 ? 'menos de 1 h' : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dias` }
const telWa = (t?: string) => { const d = (t ?? '').replace(/\D/g, ''); return d ? `https://wa.me/${d.startsWith('55') ? d : '55' + d}` : null }

function Pendentes() {
  const qc = useQueryClient()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const q = useQuery({
    queryKey: ['mat-pendentes'], refetchInterval: 60_000,
    queryFn: async () => {
      const [{ data: ms, error }, { data: cfg }] = await Promise.all([
        withTimeout(supabase.from('mat_matriculas').select('id,numero,status,aluno,criado_em,atualizado_em,condicoes,lembretes,ultimo_lembrete_em').in('status', ['aguardando_aceite', 'aguardando_pagamento']).order('atualizado_em', { ascending: true }).limit(500), 15000, 'Pendentes'),
        supabase.from('mat_config').select('lembretes_ativo,max_lembretes').eq('id', 1).maybeSingle(),
      ])
      if (error) throw error
      return { ms: ms ?? [], cfg }
    },
  })
  const recarregar = () => qc.invalidateQueries({ queryKey: ['mat-pendentes'] })
  const exec = async (id: string, body: Record<string, unknown>, ok: string) => {
    setOcupado(id)
    try { await admin({ ...body, id }); toast.success(ok); recarregar() } catch (e) { toast.error((e as Error).message) } finally { setOcupado(null) }
  }
  const alternar = async () => {
    await supabase.auth.getSession()
    const { data, error } = await supabase.from('mat_config').update({ lembretes_ativo: !q.data?.cfg?.lembretes_ativo }).eq('id', 1).select('id')
    if (error || !data?.length) toast.error('Só o admin liga os lembretes.'); else recarregar()
  }
  const ms = q.data?.ms ?? []
  const semAssinar = ms.filter((m: any) => m.status === 'aguardando_aceite').length
  const semPagar = ms.length - semAssinar
  const ligado = !!q.data?.cfg?.lembretes_ativo

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="glass-card p-4"><p className="text-2xl font-bold">{semAssinar}</p><p className="text-xs text-[var(--text-muted)]">Começaram e não assinaram</p></div>
        <div className="glass-card p-4"><p className="text-2xl font-bold">{semPagar}</p><p className="text-xs text-[var(--text-muted)]">Assinaram e não pagaram</p></div>
        <div className="glass-card flex items-center justify-between gap-3 p-4">
          <div><p className="flex items-center gap-1.5 text-sm font-semibold"><BellRing className="h-4 w-4" /> Lembretes automáticos</p><p className="text-xs text-[var(--text-muted)]">E-mail em até {q.data?.cfg?.max_lembretes ?? 4} avisos (2 h, 1, 3 e 4 dias depois), das 7h às 21h.</p></div>
          <button onClick={alternar} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${ligado ? 'bg-emerald-600 text-white' : 'btn-pill'}`}>{ligado ? 'Ligado' : 'Desligado'}</button>
        </div>
      </div>
      <p className="text-xs text-[var(--text-muted)]">Quem está aqui ainda NÃO é aluno: só vira aluno (conta no Portal) quando o pagamento é confirmado. Em 14 dias sem avanço a matrícula expira.</p>
      <div className="glass-card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="p-3">Etapa</th><th>Parado há</th><th>Pessoa</th><th>Curso</th><th>Lembretes</th><th></th></tr></thead>
          <tbody>
            {ms.map((m: any) => {
              const wa = telWa(m.aluno?.telefone)
              return (
                <tr key={m.id} className="border-t border-[var(--border-subtle)] align-top">
                  <td className="p-3">{m.status === 'aguardando_aceite' ? <span className="text-amber-500">Não assinou</span> : <span className="text-sky-500">Assinou, sem pagar</span>}<div className="text-[10px] text-[var(--text-muted)]">nº {m.numero}</div></td>
                  <td>{ha(m.atualizado_em)}</td>
                  <td>{m.aluno?.nome}<div className="text-xs text-[var(--text-muted)]">{m.aluno?.email}</div></td>
                  <td>{m.condicoes?.oferta?.curso}</td>
                  <td className="text-xs">{m.lembretes} {m.ultimo_lembrete_em ? `· último há ${ha(m.ultimo_lembrete_em)}` : ''}</td>
                  <td className="whitespace-nowrap">
                    {wa && <a className="inline-block p-2" href={wa} target="_blank" rel="noreferrer" title="Chamar no WhatsApp"><MessageCircle className="h-4 w-4" /></a>}
                    <button className="p-2 disabled:opacity-40" disabled={ocupado === m.id} title="Enviar lembrete por e-mail agora" onClick={() => exec(m.id, { action: 'lembrete' }, 'Lembrete enviado.')}><BellRing className="h-4 w-4" /></button>
                    {m.status === 'aguardando_pagamento' && <button className="p-2 text-emerald-500 disabled:opacity-40" disabled={ocupado === m.id} title="Confirmar pagamento (baixa manual): cria o acesso ao Portal" onClick={() => { if (window.confirm(`Confirmar o pagamento de ${m.aluno?.nome}? Isso cria o acesso ao Portal e envia o e-mail de boas-vindas.`)) exec(m.id, { action: 'confirmar_pagamento', forma: 'manual' }, 'Pagamento confirmado: aluno ativo.') }}><Check className="h-4 w-4" /></button>}
                    <button className="p-2 text-red-400 disabled:opacity-40" disabled={ocupado === m.id} title="Cancelar esta matrícula" onClick={() => { if (window.confirm('Cancelar esta matrícula em aberto?')) exec(m.id, { action: 'cancelar' }, 'Matrícula cancelada.') }}><XCircle className="h-4 w-4" /></button>
                  </td>
                </tr>
              )
            })}
            {!q.isLoading && !ms.length && <tr><td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">Nenhuma matrícula pendente.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Matriculas() {
  const q = useQuery({
    queryKey: ['mat-matriculas-admin'],
    queryFn: async () => {
      const [{ data: ms }, { data: acs }] = await Promise.all([
        withTimeout(supabase.from('mat_matriculas').select('id,numero,status,aluno,criado_em,condicoes').in('status', ['ativa', 'cancelada', 'expirada']).order('criado_em', { ascending: false }).limit(300), 15000, 'Matrículas'),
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
          {!q.isLoading && !q.data?.length && <tr><td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">Nenhuma matrícula confirmada ainda.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

export function OfertasAdmin() {
  const qc = useQueryClient()
  const [sub, setSub] = useState<'ofertas' | 'pendentes' | 'matriculas'>('ofertas')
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
        {([['ofertas', 'Ofertas de matrícula'], ['pendentes', 'Pendentes'], ['matriculas', 'Matrículas']] as const).map(([k, t]) => <button key={k} onClick={() => setSub(k)} className={`rounded-full px-4 py-1.5 text-sm ${sub === k ? 'bg-[var(--text-main)] text-[var(--bg-main)]' : 'btn-pill'}`}>{t}</button>)}
        {sub === 'ofertas' && <Btn className="ml-auto" onClick={nova}><Plus className="mr-1 inline h-4 w-4" />Nova oferta</Btn>}
      </div>
      {sub === 'pendentes' ? <Pendentes /> : sub === 'matriculas' ? <Matriculas /> : edit ? (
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
