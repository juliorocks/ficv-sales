import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Loader2, Pencil, UserRound } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withTimeout } from '../../utils/withTimeout'

type Pessoa = { nome: string; cpf: string; email: string; telefone: string; cep?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; uf?: string }
type Mat = {
  id: string; numero: number; status: string; criado_em: string; aluno: Pessoa; responsavel: Pessoa | null
  curso?: string; semestre_letivo?: string; periodo_letivo?: string; turno?: string; modalidade?: string; data_inicio?: string
  valor_total?: number | null; num_parcelas?: number | null; valor_parcela?: number | null; dia_vencimento?: number | null; aceito_em: string | null; pdf: boolean
}
type Resp = { dados: { nome: string; cpf: string; email: string | null; telefone: string | null; ra: string | null }; matriculas: Mat[] }

const brl = (v?: number | null) => v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (d?: string | null) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '—'
const cpfM = (c: string) => c.replace(/\D/g, '').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
const ST: Record<string, string> = { aguardando_aceite: 'Aguardando assinatura', aguardando_pagamento: 'Aguardando pagamento', ativa: 'Matrícula ativa', cancelada: 'Cancelada' }
const endereco = (p: Pessoa) => [[p.logradouro, p.numero && `nº ${p.numero}`, p.complemento].filter(Boolean).join(', '), p.bairro, [p.cidade, p.uf].filter(Boolean).join('/'), p.cep && `CEP ${p.cep.replace(/(\d{5})(\d{3})/, '$1-$2')}`].filter(Boolean).join(' · ')

const Linha = ({ r, v }: { r: string; v?: string | null }) => v ? <div className="flex flex-col sm:flex-row sm:gap-3 py-1.5"><span className="sm:w-40 shrink-0 text-xs text-[var(--text-muted)]">{r}</span><span className="text-sm text-[var(--text-main)] break-words">{v}</span></div> : null


function EditarContato({ dados, onFim }: { dados: Resp['dados']; onFim: () => void }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState(dados.email ?? '')
  const [tel, setTel] = useState(dados.telefone ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const salvar = async () => {
    setErro(''); setSalvando(true)
    try {
      await supabase.auth.getSession()
      const { data, error } = await withTimeout(supabase.functions.invoke('aluno-portal', { body: { action: 'cadastro_editar', email, telefone: tel } }), 20000, 'Salvar')
      if (error || data?.error) throw new Error(data?.error ?? 'Não foi possível salvar agora.')
      await qc.invalidateQueries({ queryKey: ['aluno-cadastro'] })
      onFim()
    } catch (e) { setErro((e as Error).message) } finally { setSalvando(false) }
  }
  const campo = 'w-full rounded-2xl border border-[var(--ava-line)] bg-[var(--ava-panel)] px-4 py-3 text-sm outline-none focus:border-[var(--ava-text)]'
  return (
    <div className="space-y-3 pt-1">
      <label className="block text-xs text-[var(--text-muted)]">E-mail<input value={email} onChange={e => setEmail(e.target.value)} type="email" inputMode="email" className={`${campo} mt-1`} /></label>
      <label className="block text-xs text-[var(--text-muted)]">Telefone / WhatsApp (com DDD)<input value={tel} onChange={e => setTel(e.target.value)} inputMode="tel" className={`${campo} mt-1`} /></label>
      <p className="text-xs text-[var(--text-muted)]">Nome, CPF e RA só a secretaria altera.</p>
      {erro && <p className="text-sm text-red-500">{erro}</p>}
      <div className="flex gap-2">
        <button onClick={salvar} disabled={salvando} className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</button>
        <button onClick={onFim} className="rounded-full border border-[var(--ava-line)] px-5 py-2.5 text-sm">Cancelar</button>
      </div>
    </div>
  )
}

export function AlunoCadastro() {
  const [editando, setEditando] = useState(false)
  const q = useQuery<Resp>({
    queryKey: ['aluno-cadastro'], retry: 1, staleTime: 60_000,
    queryFn: async () => {
      await supabase.auth.getSession()
      const { data, error } = await withTimeout(supabase.functions.invoke('aluno-portal', { body: { action: 'cadastro' } }), 20000, 'Cadastro')
      if (error || data?.error) throw new Error(data?.error ?? 'Não foi possível carregar agora.')
      return data as Resp
    },
  })
  const [baixando, setBaixando] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const baixar = async (m: Mat) => {
    setErro(''); setBaixando(m.id)
    try {
      await supabase.auth.getSession()
      const { data, error } = await supabase.functions.invoke('aluno-portal', { body: { action: 'contrato_pdf', matricula_id: m.id } })
      if (error || !(data instanceof Blob)) throw new Error('Não foi possível baixar o contrato agora.')
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      const a = document.createElement('a'); a.href = url; a.download = `contrato-${m.numero}.pdf`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) { setErro((e as Error).message) } finally { setBaixando(null) }
  }

  if (q.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" /></div>
  if (q.isError || !q.data) return <p className="py-10 text-center text-sm text-[var(--text-muted)]">{(q.error as Error)?.message ?? 'Não foi possível carregar.'}</p>
  const { dados, matriculas } = q.data

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-[var(--text-main)]">Meu cadastro</h2>
      <section className="glass-card p-4 sm:p-5">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]"><UserRound className="h-4 w-4" /> Dados pessoais{!editando && <button onClick={() => setEditando(true)} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--ava-line)] px-3 py-1 text-xs font-medium hover:bg-[var(--ava-surface)]"><Pencil className="h-3.5 w-3.5" /> Editar contato</button>}</p>
        <Linha r="Nome" v={dados.nome} /><Linha r="CPF" v={cpfM(dados.cpf)} /><Linha r="RA" v={dados.ra} />
        {editando ? <EditarContato dados={dados} onFim={() => setEditando(false)} /> : <><Linha r="E-mail" v={dados.email} /><Linha r="Telefone" v={dados.telefone} /></>}
      </section>

      {matriculas.length === 0 && <p className="rounded-xl bg-[var(--bg-card-hover)] p-4 text-sm text-[var(--text-muted)]">Nenhum contrato de matrícula digital encontrado. Se você se matriculou pela secretaria, procure-a para pedir uma cópia.</p>}

      {matriculas.map(m => (
        <section key={m.id} className="glass-card space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-sm font-semibold text-[var(--text-main)]">{m.curso}</p><p className="text-xs text-[var(--text-muted)]">Matrícula nº {m.numero} · {ST[m.status] ?? m.status}</p></div>
            {m.pdf && (
              <button onClick={() => baixar(m)} disabled={baixando === m.id} className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-60">
                {baixando === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Contrato assinado (PDF)
              </button>
            )}
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            <Linha r="Semestre / período" v={[m.semestre_letivo, m.periodo_letivo].filter(Boolean).join(' · ')} />
            <Linha r="Turno / modalidade" v={[m.turno, m.modalidade].filter(Boolean).join(' · ')} />
            <Linha r="Início das aulas" v={m.data_inicio ? data(m.data_inicio) : null} />
            <Linha r="Valor total" v={m.valor_total != null ? brl(m.valor_total) : null} />
            <Linha r="Parcelas" v={m.num_parcelas ? `${m.num_parcelas}x de ${brl(m.valor_parcela)}, vencimento dia ${m.dia_vencimento ?? '—'}` : null} />
            <Linha r="Endereço" v={endereco(m.aluno)} />
            <Linha r="Responsável financeiro" v={m.responsavel ? `${m.responsavel.nome} · CPF ${cpfM(m.responsavel.cpf)}` : 'O próprio aluno'} />
            <Linha r="Contrato assinado em" v={m.aceito_em ? new Date(m.aceito_em).toLocaleString('pt-BR') : null} />
          </div>
          {!m.pdf && <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]"><FileText className="h-4 w-4" /> Contrato ainda não assinado.</p>}
        </section>
      ))}
      {erro && <p className="text-sm text-red-500">{erro}</p>}
    </div>
  )
}
