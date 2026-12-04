/**
 * Prévia do contrato (aba "Contrato" do Acadêmico, só admin): o formulário faz o papel da etapa de dados do aluno e o
 * contrato ao lado se preenche na hora, com a mesma regra (`contratoRender.ts`) que o checkout vai usar.
 */
import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { Inp, CAMPO, Btn } from '../cpa/cpaUi'
import { montarVariaveis, renderContrato, type DadosContrato, type Pessoa, type OfertaContrato } from '@/utils/contratoRender'
import { CONTRATO_FACULDADE_V1 } from '@/contrato/faculdade_v1'
import { ContratoView, contratoHtml } from './ContratoView'

const PESSOA: Pessoa = { nome: 'Maria da Silva Souza', cpf: '12345678901', email: 'maria@exemplo.com', telefone: '83991234567', cep: '58036630', logradouro: 'Rua das Flores', numero: '120', complemento: 'apto 301', bairro: 'Aeroclube', cidade: 'João Pessoa', uf: 'PB' }
const OFERTA: OfertaContrato = {
  curso: 'Bacharelado em Teologia', turma: 'Teologia EAD 2027.1 - P1', semestre_letivo: '2027.1', periodo_letivo: 'P1', turno: 'Noturno', modalidade: 'ead', carga_horaria: 360, nivel: 'graduacao',
  data_inicio: '2027-02-01', data_termino: '2027-06-30', valor_total: 3600, num_parcelas: 6, valor_parcela: 600, dia_vencimento: 10, pontualidade_pct: 10, min_alunos: 10, prazo_min_alunos: '2027-01-20', prazo_restituicao_dias: 30,
}

const F = ({ r, children }: { r: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{r}</span>{children}</label>

export function ContratoPreview() {
  const [aluno, setAluno] = useState<Pessoa>(PESSOA)
  const [resp, setResp] = useState<Pessoa>({ ...PESSOA, nome: '', cpf: '', email: '', telefone: '' })
  const [eAluno, setEAluno] = useState(true)
  const [o, setO] = useState<OfertaContrato>(OFERTA)
  const [cupom, setCupom] = useState<number | null>(null)
  const [aba, setAba] = useState<'contrato' | 'anexo'>('contrato')

  const ofertas = useQuery({
    queryKey: ['mat-ofertas-preview'],
    queryFn: async () => {
      const { data } = await withTimeout(supabase.from('mat_ofertas').select('id,nome,nivel,modalidade,turno,carga_horaria,semestre_letivo,periodo_letivo,data_inicio,data_termino,valor_total,num_parcelas,valor_parcela,dia_vencimento,desconto_pontualidade_pct,min_alunos,prazo_min_alunos,prazo_restituicao_dias').order('nome').limit(300), 15000, 'Ofertas')
      return (data ?? []) as any[]
    },
  })
  const carregar = (id: string) => {
    const x = ofertas.data?.find((i) => i.id === id)
    if (!x) return
    setO({ curso: x.nome, turma: x.nome, semestre_letivo: x.semestre_letivo ?? '', periodo_letivo: x.periodo_letivo ?? '', turno: x.turno ?? '', modalidade: x.modalidade ?? '', carga_horaria: x.carga_horaria, nivel: x.nivel,
      data_inicio: x.data_inicio ?? '', data_termino: x.data_termino ?? '', valor_total: x.valor_total, num_parcelas: x.num_parcelas, valor_parcela: x.valor_parcela, dia_vencimento: x.dia_vencimento,
      pontualidade_pct: x.desconto_pontualidade_pct, min_alunos: x.min_alunos, prazo_min_alunos: x.prazo_min_alunos, prazo_restituicao_dias: x.prazo_restituicao_dias })
  }

  const dados: DadosContrato = { aluno, responsavel: resp, responsavel_e_aluno: eAluno, oferta: o, matricula_numero: 5000000, cupom_pct: cupom }
  const r = useMemo(() => renderContrato(CONTRATO_FACULDADE_V1.corpo, montarVariaveis(dados)), [aluno, resp, eAluno, o, cupom]) // eslint-disable-line react-hooks/exhaustive-deps
  const anexo = CONTRATO_FACULDADE_V1.anexos[0].corpo

  const pa = (k: keyof Pessoa) => ({ value: aluno[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setAluno({ ...aluno, [k]: e.target.value }) })
  const pr = (k: keyof Pessoa) => ({ value: resp[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setResp({ ...resp, [k]: e.target.value }) })
  const num = (k: keyof OfertaContrato) => ({ type: 'number' as const, value: (o[k] as number | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setO({ ...o, [k]: e.target.value === '' ? null : Number(e.target.value) }) })
  const txt = (k: keyof OfertaContrato) => ({ value: (o[k] as string | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setO({ ...o, [k]: e.target.value }) })

  const imprimir = () => {
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(contratoHtml([r.texto, anexo], 'Contrato de Prestação de Serviços Educacionais'))
    w.document.close()
    setTimeout(() => w.print(), 300)
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-[var(--text-main)]">Contrato de matrícula (prévia)</h3>
        <p className="text-sm text-[var(--text-muted)]">Modelo da Faculdade, versão 1 (rascunho, aguardando o jurídico). Preencha os dados à esquerda: o contrato se monta na hora, como vai acontecer no checkout.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-4">
          <div className="glass-card space-y-2 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Dados do aluno</p>
            <F r="Nome"><Inp {...pa('nome')} /></F>
            <div className="grid grid-cols-2 gap-2"><F r="CPF"><Inp {...pa('cpf')} /></F><F r="Telefone"><Inp {...pa('telefone')} /></F></div>
            <F r="E-mail"><Inp {...pa('email')} /></F>
            <div className="grid grid-cols-3 gap-2"><F r="CEP"><Inp {...pa('cep')} /></F><div className="col-span-2"><F r="Rua"><Inp {...pa('logradouro')} /></F></div></div>
            <div className="grid grid-cols-3 gap-2"><F r="Número"><Inp {...pa('numero')} /></F><div className="col-span-2"><F r="Complemento"><Inp {...pa('complemento')} /></F></div></div>
            <div className="grid grid-cols-3 gap-2"><F r="Bairro"><Inp {...pa('bairro')} /></F><F r="Cidade"><Inp {...pa('cidade')} /></F><F r="UF"><Inp {...pa('uf')} maxLength={2} /></F></div>
            <label className="flex items-center gap-2 pt-1 text-sm text-[var(--text-main)]"><input type="checkbox" checked={eAluno} onChange={(e) => setEAluno(e.target.checked)} /> Sou eu mesmo o responsável financeiro</label>
          </div>
          {!eAluno && (
            <div className="glass-card space-y-2 p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Responsável financeiro</p>
              <F r="Nome"><Inp {...pr('nome')} /></F>
              <div className="grid grid-cols-2 gap-2"><F r="CPF"><Inp {...pr('cpf')} /></F><F r="Telefone"><Inp {...pr('telefone')} /></F></div>
              <F r="E-mail"><Inp {...pr('email')} /></F>
              <div className="grid grid-cols-3 gap-2"><F r="CEP"><Inp {...pr('cep')} /></F><div className="col-span-2"><F r="Rua"><Inp {...pr('logradouro')} /></F></div></div>
              <div className="grid grid-cols-3 gap-2"><F r="Número"><Inp {...pr('numero')} /></F><div className="col-span-2"><F r="Complemento"><Inp {...pr('complemento')} /></F></div></div>
              <div className="grid grid-cols-3 gap-2"><F r="Bairro"><Inp {...pr('bairro')} /></F><F r="Cidade"><Inp {...pr('cidade')} /></F><F r="UF"><Inp {...pr('uf')} maxLength={2} /></F></div>
            </div>
          )}
          <div className="glass-card space-y-2 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Curso e condições (vêm da oferta)</p>
            {!!ofertas.data?.length && (
              <F r="Carregar de uma oferta cadastrada">
                <select className={CAMPO} defaultValue="" onChange={(e) => carregar(e.target.value)}>
                  <option value="">— exemplo —</option>
                  {ofertas.data.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select>
              </F>
            )}
            <F r="Curso"><Inp {...txt('curso')} /></F>
            <F r="Turma"><Inp {...txt('turma')} /></F>
            <div className="grid grid-cols-3 gap-2"><F r="Semestre"><Inp {...txt('semestre_letivo')} /></F><F r="Período"><Inp {...txt('periodo_letivo')} /></F><F r="Turno"><Inp {...txt('turno')} /></F></div>
            <div className="grid grid-cols-2 gap-2">
              <F r="Nível"><select className={CAMPO} value={o.nivel} onChange={(e) => setO({ ...o, nivel: e.target.value as any })}><option value="graduacao">Graduação</option><option value="pos">Pós-graduação</option></select></F>
              <F r="Modalidade"><select className={CAMPO} value={o.modalidade} onChange={(e) => setO({ ...o, modalidade: e.target.value })}><option value="presencial">Presencial</option><option value="semipresencial">Semipresencial</option><option value="ead">EaD</option></select></F>
            </div>
            <div className="grid grid-cols-3 gap-2"><F r="Carga (h)"><Inp {...num('carga_horaria')} /></F><F r="Início"><Inp type="date" {...txt('data_inicio')} /></F><F r="Término"><Inp type="date" {...txt('data_termino')} /></F></div>
            <div className="grid grid-cols-3 gap-2"><F r="Valor total"><Inp {...num('valor_total')} step="0.01" /></F><F r="Parcelas"><Inp {...num('num_parcelas')} /></F><F r="Valor parcela"><Inp {...num('valor_parcela')} step="0.01" /></F></div>
            <div className="grid grid-cols-3 gap-2"><F r="Dia venc."><Inp {...num('dia_vencimento')} /></F><F r="Pontual. %"><Inp {...num('pontualidade_pct')} /></F><F r="Cupom %"><Inp type="number" value={cupom ?? ''} onChange={(e) => setCupom(e.target.value === '' ? null : Number(e.target.value))} /></F></div>
            <div className="grid grid-cols-3 gap-2"><F r="Mín. alunos"><Inp {...num('min_alunos')} /></F><F r="Prazo mín."><Inp type="date" {...txt('prazo_min_alunos')} /></F><F r="Restit. (dias)"><Inp {...num('prazo_restituicao_dias')} /></F></div>
          </div>
        </div>

        <div className="glass-card p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(['contrato', 'anexo'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setAba(k)} className={`rounded-full px-3 py-1 text-xs font-medium ${aba === k ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)]'}`}>{k === 'contrato' ? 'Contrato' : 'Anexo I (LGPD)'}</button>
            ))}
            <div className="ml-auto"><Btn variant="outline" size="sm" onClick={imprimir}><Printer className="mr-1 inline h-3.5 w-3.5" />Imprimir / PDF</Btn></div>
          </div>
          {r.faltando.length > 0 && (
            <div className="mb-3 flex items-start gap-2 rounded-lg bg-amber-500/15 p-3 text-xs text-amber-600">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Faltam dados para fechar este contrato (marcados em amarelo): {r.faltando.join(', ')}.</span>
            </div>
          )}
          <div className="max-h-[75vh] overflow-auto pr-2">
            {aba === 'contrato' ? <ContratoView texto={r.texto} /> : <ContratoView texto={anexo} />}
          </div>
        </div>
      </div>
    </div>
  )
}
