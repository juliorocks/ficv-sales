/**
 * Cadastro completo do curso (Acadêmico > Cursos): as mesmas informações do cadastro de curso do Sponte
 * (dados, matriz curricular, autorização, perfil/currículo, planos financeiros, horas complementares e
 * documentos de matrícula), no layout do sistema. Tabelas: ac_programas e ac_programa_{disciplinas,planos,documentos}.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { showError, showSuccess } from '@/utils/toast'
import { Btn, CAMPO, Inp } from '../cpa/cpaUi'
import { Modal, PAINEL, Rot } from '../ava-admin/ui'
import { AlunosDoCurso } from './AlunosDoCurso'
import { PerguntaSite, propostaParaSite, type PropostaSite } from './PropostaSite'

const T = (p: PromiseLike<any>) => withTimeout(p, 20000, 'Consulta')

type Disc = { modulo: string; nome: string; carga_horaria: string; optativa: boolean }
type Parte = { n_parcelas: string; valor: string; data_inicial: string; forma: string; categoria: string; bolsa: string; abatimento: string }
type Plano = { id?: number; modulo: string; descricao: string; ativo: boolean; padrao: boolean; mensalidade: Parte; material: Parte; matricula: Parte; outros: Parte; web_disponivel: boolean; web_texto: string; pontualidade: string }
type Doc = { nome: string; obrigatorio: boolean }

const PARTE0: Parte = { n_parcelas: '', valor: '', data_inicial: '', forma: '', categoria: '', bolsa: '', abatimento: '' }
const PLANO0: Plano = { modulo: '1', descricao: '', ativo: true, padrao: false, mensalidade: PARTE0, material: PARTE0, matricula: PARTE0, outros: PARTE0, web_disponivel: false, web_texto: '', pontualidade: '' }
const REQ = ['Ensino Fundamental Completo', 'Ensino Médio Completo', 'Ensino Superior Completo']
const ABAS = ['Dados do curso', 'Matriz curricular', 'Autorização', 'Perfil e currículo', 'Financeiro', 'Horas complementares', 'Documentos de matrícula', 'Alunos'] as const
const PARTES: [keyof Pick<Plano, 'mensalidade' | 'material' | 'matricula' | 'outros'>, string][] = [['mensalidade', 'Mensalidade'], ['material', 'Material'], ['matricula', 'Matrícula'], ['outros', 'Outros']]

const linhaDoPlano = (p: Plano, pid: number) => ({
          programa_id: pid, modulo: Number(p.modulo) || 1, descricao: p.descricao.trim(), ativo: p.ativo, padrao: p.padrao,
          dados: { pontualidade_pct: n(p.pontualidade), ...Object.fromEntries(PARTES.map(([k]) => [k, { n_parcelas: n(p[k].n_parcelas), valor: n(p[k].valor), data_inicial: p[k].data_inicial || null, forma: p[k].forma.trim(), categoria: p[k].categoria.trim(), bolsa: p[k].bolsa.trim(), abatimento: n(p[k].abatimento) }])) },
          matricula_web: { disponivel: p.web_disponivel, texto: p.web_texto.trim() },
        })

const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))
const s = (v: unknown) => (v == null ? '' : String(v))
const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function Sel({ v, set, children }: { v: string; set: (v: string) => void; children: React.ReactNode }) {
  return <select value={v} onChange={e => set(e.target.value)} className={CAMPO}>{children}</select>
}
function Check({ v, set, children }: { v: boolean; set: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v} onChange={e => set(e.target.checked)} /> {children}</label>
}
const Grade = ({ children, c = 'sm:grid-cols-3' }: { children: React.ReactNode; c?: string }) => <div className={`grid gap-x-3 ${c}`}>{children}</div>
function Campo({ rot, v, set, tipo = 'text', ph }: { rot: string; v: string; set: (v: string) => void; tipo?: string; ph?: string }) {
  return <div><Rot>{rot}</Rot><Inp type={tipo} value={v} placeholder={ph ?? `Digite ${rot.toLowerCase()}`} onChange={e => set(e.target.value)} /></div>
}

/** parcelas da mensalidade a partir da data inicial (um mês entre cada), só para conferência na tela */
function parcelas(p: Parte): { i: number; valor: number; venc: string }[] {
  const q = Number(p.n_parcelas), v = n(p.valor)
  if (!q || !v || !p.data_inicial) return []
  const [a, m, d] = p.data_inicial.split('-').map(Number)
  return Array.from({ length: Math.min(q, 60) }, (_, i) => {
    const dt = new Date(a, m - 1 + i, d)
    return { i: i + 1, valor: v, venc: dt.toLocaleDateString('pt-BR') }
  })
}

export function CursoForm({ inicial, onClose, onAbrirAluno }: { onAbrirAluno?: (alunoId: number) => void; inicial: { id?: number; nome?: string; nivel?: 'graduacao' | 'pos'; ativo?: boolean }; onClose: () => void }) {
  const qc = useQueryClient()
  const [id, setId] = useState(inicial.id)
  const [fecharDepois, setFecharDepois] = useState(false)
  const [aba, setAba] = useState<(typeof ABAS)[number]>('Dados do curso')
  const [pronto, setPronto] = useState(!id)
  const [propSite, setPropSite] = useState<PropostaSite | null>(null)
  const [f, setF] = useState<Record<string, any>>({
    nome: inicial.nome ?? '', nivel: inicial.nivel ?? 'graduacao', ativo: inicial.ativo !== false, sigla: '', modular: false, n_modulos: '', vagas: '', pt_equilibrio: '',
    idade_minima: '', min_matriculas: '', max_dependencias: '', tempo_max_anos: '', requisitos: [] as string[], coordenador: '', diretores: '',
    aut_tipo: 'Autorização', aut_numero: '', aut_data: '', aut_orgao: 'MEC', aut_dou: '', aut_emec: '', aut_obs: '', perfil_egresso: '', curriculo: '', horas_complementares: '',
  })
  const [discs, setDiscs] = useState<Disc[]>([])
  const [planos, setPlanos] = useState<Plano[]>([])
  const [docs, setDocs] = useState<Doc[]>([])
  const [planoAberto, setPlanoAberto] = useState<number | null>(null)
  const [parteAberta, setParteAberta] = useState<Record<number, string>>({})

  useQuery({
    queryKey: ['curso-completo', id], enabled: !!id, refetchOnWindowFocus: false, staleTime: Infinity,
    queryFn: async () => {
      const [pr, di, pl, dc] = await Promise.all([
        T(supabase.from('ac_programas').select('*').eq('id', id!).single()),
        T(supabase.from('ac_programa_disciplinas').select('*').eq('programa_id', id!).order('modulo').order('ordem')),
        T(supabase.from('ac_programa_planos').select('*').eq('programa_id', id!).order('modulo').order('id')),
        T(supabase.from('ac_programa_documentos').select('*').eq('programa_id', id!).order('id')),
      ])
      for (const r of [pr, di, pl, dc]) if (r.error) throw r.error
      const p = pr.data, a = p.autorizacao ?? {}
      setF({
        nome: p.nome, nivel: p.nivel, ativo: p.ativo, sigla: s(p.sigla), modular: !!p.modular, n_modulos: s(p.n_modulos), vagas: s(p.vagas), pt_equilibrio: s(p.pt_equilibrio),
        idade_minima: s(p.idade_minima), min_matriculas: s(p.min_matriculas), max_dependencias: s(p.max_dependencias), tempo_max_anos: s(p.tempo_max_anos),
        requisitos: p.requisitos ?? [], coordenador: s(p.coordenador), diretores: s(p.diretores), aut_tipo: a.tipo ?? 'Autorização', aut_numero: s(a.numero), aut_data: s(a.data),
        aut_orgao: a.orgao ?? 'MEC', aut_dou: s(a.dou), aut_emec: s(a.emec), aut_obs: s(a.obs), perfil_egresso: s(p.perfil_egresso), curriculo: s(p.curriculo), horas_complementares: s(p.horas_complementares),
      })
      setDiscs(di.data.map((x: any) => ({ modulo: s(x.modulo), nome: x.nome, carga_horaria: s(x.carga_horaria), optativa: !!x.optativa })))
      setPlanos(pl.data.map((x: any): Plano => {
        const d = x.dados ?? {}, w = x.matricula_web ?? {}
        const par = (k: string): Parte => ({ ...PARTE0, ...Object.fromEntries(Object.entries(d[k] ?? {}).map(([a, b]) => [a, s(b)])) })
        return { id: x.id, modulo: s(x.modulo), descricao: x.descricao, ativo: x.ativo, padrao: x.padrao, mensalidade: par('mensalidade'), material: par('material'), matricula: par('matricula'), outros: par('outros'), web_disponivel: !!w.disponivel, web_texto: s(w.texto), pontualidade: s(d.pontualidade_pct) }
      }))
      setDocs(dc.data.map((x: any) => ({ nome: x.nome, obrigatorio: x.obrigatorio })))
      setPronto(true)
      return true
    },
  })

  const salvar = useMutation({
    mutationFn: async (_fechar: boolean) => {
      if (!f.nome.trim()) throw new Error('Informe o nome do curso.')
      await supabase.auth.getSession()
      const linha = {
        nome: f.nome.trim(), nivel: f.nivel, ativo: f.ativo, sigla: f.sigla.trim() || null, modular: f.modular, n_modulos: n(f.n_modulos), vagas: n(f.vagas), pt_equilibrio: n(f.pt_equilibrio),
        idade_minima: n(f.idade_minima), min_matriculas: n(f.min_matriculas), max_dependencias: n(f.max_dependencias), tempo_max_anos: n(f.tempo_max_anos), requisitos: f.requisitos,
        coordenador: f.coordenador.trim() || null, diretores: f.diretores.trim() || null,
        autorizacao: { tipo: f.aut_tipo, numero: f.aut_numero.trim(), data: f.aut_data, orgao: f.aut_orgao.trim(), dou: f.aut_dou, emec: f.aut_emec.trim(), obs: f.aut_obs.trim() },
        perfil_egresso: f.perfil_egresso.trim() || null, curriculo: f.curriculo.trim() || null, horas_complementares: n(f.horas_complementares),
      }
      let pid = id
      if (pid) {
        const r = await T(supabase.from('ac_programas').update(linha).eq('id', pid).select())
        if (r.error) throw r.error
        if (!r.data?.length) throw new Error('Nada foi salvo (sem permissão?).')
      } else {
        const r = await T(supabase.from('ac_programas').insert(linha).select('id').single())
        if (r.error) throw r.error
        pid = r.data.id as number
        setId(pid)
      }
      const troca = async (tabela: string, linhas: Record<string, unknown>[]) => {
        const del = await T(supabase.from(tabela).delete().eq('programa_id', pid!)); if (del.error) throw del.error
        if (linhas.length) { const ins = await T(supabase.from(tabela).insert(linhas)); if (ins.error) throw ins.error }
      }
      await troca('ac_programa_disciplinas', discs.filter(d => d.nome.trim()).map((d, i) => ({ programa_id: pid, modulo: Number(d.modulo) || 1, nome: d.nome.trim(), carga_horaria: n(d.carga_horaria), optativa: d.optativa, ordem: i })))
      // os planos mantêm o id: as ofertas de matrícula ficam ligadas a eles
      const validos = planos.filter(p => p.descricao.trim())
      const idsMantidos = validos.filter(p => p.id).map(p => p.id!)
      const atuais = await T(supabase.from('ac_programa_planos').select('id').eq('programa_id', pid!)); if (atuais.error) throw atuais.error
      const apagar = (atuais.data ?? []).map((x: any) => x.id as number).filter((x: number) => !idsMantidos.includes(x))
      if (apagar.length) { const d = await T(supabase.from('ac_programa_planos').delete().in('id', apagar)); if (d.error) throw d.error }
      for (const p of validos) {
        const linhaPlano = linhaDoPlano(p, pid!)
        const r = p.id ? await T(supabase.from('ac_programa_planos').update(linhaPlano).eq('id', p.id)) : await T(supabase.from('ac_programa_planos').insert(linhaPlano))
        if (r.error) throw r.error
      }
      await troca('ac_programa_documentos', docs.filter(d => d.nome.trim()).map(d => ({ programa_id: pid, nome: d.nome.trim(), obrigatorio: d.obrigatorio })))
      return pid!
    },
    onSuccess: async (pid, fechar) => {
      showSuccess('Curso salvo.'); qc.invalidateQueries({ queryKey: ['academico'] }); qc.invalidateQueries({ queryKey: ['curso-completo'] })
      // se há página no site ligada a este curso, pergunta se ela deve acompanhar
      const prop = await propostaParaSite(pid, f.nome, f.coordenador, planos)
      setFecharDepois(fechar)
      if (prop) setPropSite(prop); else if (fechar) onClose()
    },
    onError: (e: Error) => showError(e.message),
  })

  // salva só um plano, sem fechar nem recarregar a tela (o resto do formulário não é tocado)
  const salvarPlano = useMutation({
    mutationFn: async (i: number) => {
      const p = planos[i]
      if (!id) throw new Error('Salve o curso uma vez antes de salvar o plano.')
      if (!p.descricao.trim()) throw new Error('Informe a descrição do plano.')
      await supabase.auth.getSession()
      const linha = linhaDoPlano(p, id)
      if (p.id) { const r = await T(supabase.from('ac_programa_planos').update(linha).eq('id', p.id).select('id')); if (r.error) throw r.error; if (!r.data?.length) throw new Error('Nada foi salvo (sem permissão?).') }
      else { const r = await T(supabase.from('ac_programa_planos').insert(linha).select('id').single()); if (r.error) throw r.error; setPlanos(x => x.map((q, j) => j === i ? { ...q, id: r.data.id } : q)) }
    },
    onSuccess: async () => {
      showSuccess('Plano salvo.'); qc.invalidateQueries({ queryKey: ['academico'] })
      const prop = await propostaParaSite(id!, f.nome, f.coordenador, planos)
      if (prop) { setFecharDepois(false); setPropSite(prop) }
    },
    onError: (e: Error) => showError(e.message),
  })

  const set = (k: string) => (v: any) => setF(x => ({ ...x, [k]: v }))
  const totalHoras = discs.filter(d => !d.optativa).reduce((t, d) => t + (n(d.carga_horaria) ?? 0), 0)
  const modulos = [...new Set(discs.map(d => Number(d.modulo) || 1))].sort((a, b) => a - b)
  const ultimoModulo = Math.max(1, ...discs.map(d => Number(d.modulo) || 1))

  return (
    <>
    {propSite && <PerguntaSite proposta={propSite} onFim={() => { setPropSite(null); if (fecharDepois) onClose() }} />}
    <Modal titulo={`${id ? 'Editar curso' : 'Novo curso'}${f.nome ? ` · ${f.nome}` : ''}`} onClose={onClose} largura="max-w-7xl" painel={false}>
      {!pronto ? <p className="py-10 text-center text-sm text-[var(--text-muted)]">Carregando…</p> : (<>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {ABAS.filter(a => a !== 'Alunos' || id).map(a => <button key={a} onClick={() => setAba(a)} className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${aba === a ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>{a}</button>)}
        </div>

        <div className={aba === 'Financeiro' ? '' : PAINEL}>
        {aba === 'Alunos' && id && <AlunosDoCurso programaIds={[id]} onAbrir={onAbrirAluno} />}
        {aba === 'Dados do curso' && (<div>
          <Campo rot="Nome do curso *" v={f.nome} set={set('nome')} />
          <Grade c="sm:grid-cols-4">
            <div><Rot>Tipo do curso *</Rot><Sel v={f.nivel} set={set('nivel')}><option value="graduacao">Graduação</option><option value="pos">Pós-graduação</option></Sel></div>
            <Campo rot="Sigla *" v={f.sigla} set={set('sigla')} />
            <Campo rot="Nº de módulos *" v={f.n_modulos} set={set('n_modulos')} tipo="number" />
            <div className="flex items-end pb-2"><Check v={f.modular} set={set('modular')}>Curso modular</Check></div>
          </Grade>
          <Grade c="sm:grid-cols-2"><Campo rot="Coordenador" v={f.coordenador} set={set('coordenador')} /><Campo rot="Diretores" v={f.diretores} set={set('diretores')} /></Grade>
          <Grade c="sm:grid-cols-4">
            <Campo rot="Nº de vagas" v={f.vagas} set={set('vagas')} tipo="number" /><Campo rot="Pt. equilíbrio" v={f.pt_equilibrio} set={set('pt_equilibrio')} tipo="number" />
            <Campo rot="Idade mínima" v={f.idade_minima} set={set('idade_minima')} tipo="number" /><Campo rot="Mín. matrículas" v={f.min_matriculas} set={set('min_matriculas')} tipo="number" />
          </Grade>
          <Grade c="sm:grid-cols-2"><Campo rot="Nº máximo de dependências por módulo" v={f.max_dependencias} set={set('max_dependencias')} tipo="number" /><Campo rot="Tempo máximo para conclusão (anos)" v={f.tempo_max_anos} set={set('tempo_max_anos')} tipo="number" /></Grade>
          <Rot>Requisitos para o curso</Rot>
          <div className="flex flex-wrap gap-x-6 gap-y-2">{REQ.map(r => <Check key={r} v={f.requisitos.includes(r)} set={c => set('requisitos')(c ? [...f.requisitos, r] : f.requisitos.filter((x: string) => x !== r))}>{r}</Check>)}</div>
          <div className="mt-4"><Check v={f.ativo} set={set('ativo')}>Curso ativo</Check></div>
        </div>)}

        {aba === 'Matriz curricular' && (<div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">{discs.length} disciplinas · {modulos.length} módulos · carga horária total (sem optativas): <strong className="text-[var(--text-main)]">{totalHoras} h</strong></p>
            <div className="flex gap-2">
              <Btn variant="ghost" onClick={() => setDiscs([...discs, { modulo: String(ultimoModulo), nome: '', carga_horaria: '', optativa: false }])}><Plus size={14} /> Disciplina</Btn>
              <Btn variant="ghost" onClick={() => setDiscs([...discs, { modulo: String(ultimoModulo + 1), nome: '', carga_horaria: '', optativa: false }])}><Plus size={14} /> Novo módulo</Btn>
            </div>
          </div>
          {discs.length === 0 && <p className="rounded-xl bg-[var(--bg-card-hover)] p-6 text-center text-sm text-[var(--text-muted)]">Nenhuma disciplina na matriz. Adicione as disciplinas de cada módulo.</p>}
          {modulos.map(m => (
            <div key={m} className="mb-4 rounded-xl bg-[var(--bg-card-hover)] p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Módulo {m} · {discs.filter(d => (Number(d.modulo) || 1) === m && !d.optativa).reduce((t, d) => t + (n(d.carga_horaria) ?? 0), 0)} h</p>
              {discs.map((d, i) => (Number(d.modulo) || 1) !== m ? null : (
                <div key={i} className="mb-1.5 grid grid-cols-[1fr_84px_auto_auto] items-center gap-2">
                  <Inp value={d.nome} placeholder="Disciplina" onChange={e => setDiscs(discs.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))} />
                  <Inp type="number" value={d.carga_horaria} placeholder="C.H." onChange={e => setDiscs(discs.map((x, j) => j === i ? { ...x, carga_horaria: e.target.value } : x))} />
                  <Check v={d.optativa} set={c => setDiscs(discs.map((x, j) => j === i ? { ...x, optativa: c } : x))}>Optativa</Check>
                  <button aria-label="Remover" onClick={() => setDiscs(discs.filter((_, j) => j !== i))} className="text-[var(--text-muted)] hover:text-red-500"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          ))}
        </div>)}

        {aba === 'Autorização' && (<div>
          <p className="text-xs text-[var(--text-muted)]">Ato regulatório do curso junto ao órgão de educação.</p>
          <Grade c="sm:grid-cols-3">
            <div><Rot>Tipo do ato</Rot><Sel v={f.aut_tipo} set={set('aut_tipo')}><option>Autorização</option><option>Reconhecimento</option><option>Renovação de reconhecimento</option></Sel></div>
            <Campo rot="Número do ato (portaria)" v={f.aut_numero} set={set('aut_numero')} /><Campo rot="Data do ato" v={f.aut_data} set={set('aut_data')} tipo="date" />
            <Campo rot="Órgão" v={f.aut_orgao} set={set('aut_orgao')} /><Campo rot="Publicação no DOU" v={f.aut_dou} set={set('aut_dou')} tipo="date" /><Campo rot="Código e-MEC" v={f.aut_emec} set={set('aut_emec')} />
          </Grade>
          <Rot>Observações</Rot><textarea className={CAMPO} rows={3} placeholder="Digite as observações" value={f.aut_obs} onChange={e => set('aut_obs')(e.target.value)} />
        </div>)}

        {aba === 'Perfil e currículo' && (<div>
          <Rot>Perfil do egresso</Rot><textarea className={CAMPO} rows={7} value={f.perfil_egresso} onChange={e => set('perfil_egresso')(e.target.value)} placeholder="Quem é o profissional formado por este curso." />
          <Rot>Currículo / objetivos do curso</Rot><textarea className={CAMPO} rows={7} value={f.curriculo} onChange={e => set('curriculo')(e.target.value)} placeholder="Objetivos, estrutura curricular, metodologia." />
        </div>)}

        {aba === 'Financeiro' && (<div>
          <div className="mb-3 flex items-center justify-between"><p className="text-xs text-[var(--text-muted)]">Planos financeiros do curso (mensalidade, material, matrícula e outros).</p>
            <Btn variant="ghost" onClick={() => { setPlanos([...planos, { ...PLANO0, padrao: planos.length === 0 }]); setPlanoAberto(planos.length) }}><Plus size={14} /> Incluir plano</Btn></div>
          {planos.length === 0 && <p className="rounded-xl bg-[var(--bg-card-hover)] p-6 text-center text-sm text-[var(--text-muted)]">Nenhum plano cadastrado.</p>}
          {planos.map((p, i) => {
            const duplicar = (k: number) => { const { id: _id, ...resto } = planos[k]; setPlanos([...planos, { ...resto, descricao: `${planos[k].descricao} (cópia)`, padrao: false, ativo: false }]); setPlanoAberto(planos.length) }
            const mut = (patch: Partial<Plano>) => setPlanos(planos.map((x, j) => j === i ? { ...x, ...patch } : x))
            const parte = parteAberta[i] ?? 'mensalidade'
            const aberto = planoAberto === i
            return (
              <div key={i} className="mb-3 rounded-xl bg-[var(--bg-card-hover)]">
                <div className={`flex items-center ${aberto ? 'rounded-t-xl bg-[var(--bg-destaque)] text-white' : ''}`}>
                <button onClick={() => setPlanoAberto(aberto ? null : i)} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3 text-left">
                  <span className="text-sm font-medium">{p.descricao || 'Novo plano'} <span className={aberto ? 'text-white/60' : 'text-[var(--text-muted)]'}>· módulo {p.modulo}</span></span>
                  <span className="flex gap-1.5 text-[11px]">{p.padrao && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">Padrão</span>}<span className={`rounded-full px-2 py-0.5 ${p.ativo ? 'bg-emerald-500/15 text-emerald-600' : 'bg-[var(--border)] text-[var(--text-muted)]'}`}>{p.ativo ? 'Ativo' : 'Inativo'}</span></span>
                </button>
                <button onClick={() => duplicar(i)} title="Duplicar plano" className={`mr-3 flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${aberto ? 'bg-white/15 hover:bg-white/25' : 'bg-[var(--bg-card)] hover:text-primary'}`}><Copy size={13} /> Duplicar</button>
                </div>
                {aberto && (
                  <div className="border-t border-[var(--border)] px-4 pb-4">
                    <div className="mb-3 max-w-xs"><Campo rot="Desconto de pontualidade (%)" v={p.pontualidade} set={v => mut({ pontualidade: v })} tipo="number" ph="Ex.: 10 (vai para a oferta de matrícula)" /></div>
                    <Grade c="sm:grid-cols-[90px_1fr_auto_auto]">
                      <Campo rot="Módulo" v={p.modulo} set={v => mut({ modulo: v })} tipo="number" />
                      <Campo rot="Descrição do plano" v={p.descricao} set={v => mut({ descricao: v })} ph="Ex.: Direito 2027.1 (6x)" />
                      <div className="flex items-end pb-2"><Check v={p.ativo} set={v => mut({ ativo: v })}>Ativo</Check></div>
                      <div className="flex items-end pb-2"><Check v={p.padrao} set={v => setPlanos(planos.map((x, j) => ({ ...x, padrao: j === i ? v : v ? false : x.padrao })))}>Plano padrão</Check></div>
                    </Grade>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {[...PARTES, ['web', 'Matrícula web'] as const].map(([k, nome]) => <button key={k} onClick={() => setParteAberta({ ...parteAberta, [i]: k })} className={`rounded-full px-3 py-1 text-xs ${parte === k ? 'bg-[var(--text-main)] text-[var(--bg-card)]' : 'bg-[var(--bg-card)] text-[var(--text-muted)]'}`}>{nome}</button>)}
                    </div>
                    {parte === 'web' ? (
                      <div className="mt-3"><Check v={p.web_disponivel} set={v => mut({ web_disponivel: v })}>Disponível para matrícula pela internet</Check>
                        <Rot>Texto exibido ao aluno</Rot><textarea className={CAMPO} rows={3} placeholder="Digite o texto que o aluno vai ver" value={p.web_texto} onChange={e => mut({ web_texto: e.target.value })} /></div>
                    ) : (() => {
                      const k = parte as 'mensalidade' | 'material' | 'matricula' | 'outros', pt = p[k]
                      const up = (patch: Partial<Parte>) => mut({ [k]: { ...pt, ...patch } } as Partial<Plano>)
                      const lista = k === 'mensalidade' ? parcelas(pt) : []
                      return (<div>
                        <Grade c="sm:grid-cols-4">
                          <Campo rot="Nº de parcelas" v={pt.n_parcelas} set={v => up({ n_parcelas: v })} tipo="number" /><Campo rot="Valor da parcela (R$)" v={pt.valor} set={v => up({ valor: v })} tipo="number" />
                          <Campo rot="Data inicial" v={pt.data_inicial} set={v => up({ data_inicial: v })} tipo="date" /><Campo rot="Abatimento (R$)" v={pt.abatimento} set={v => up({ abatimento: v })} tipo="number" />
                          <Campo rot="Forma de cobrança" v={pt.forma} set={v => up({ forma: v })} ph="Ex.: Link de pagamento" /><Campo rot="Categoria" v={pt.categoria} set={v => up({ categoria: v })} ph="Ex.: Mensalidade Direito" />
                          <div className="sm:col-span-2"><Campo rot="Bolsa / desconto" v={pt.bolsa} set={v => up({ bolsa: v })} ph="Ex.: Desconto comercial 60%" /></div>
                        </Grade>
                        {lista.length > 0 && (
                          <div className="mt-3 overflow-hidden rounded-lg bg-[var(--bg-card)]">
                            <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="px-3 py-2">Parcela</th><th className="px-3 py-2">Valor</th><th className="px-3 py-2">Vencimento</th></tr></thead>
                              <tbody>{lista.map(l => <tr key={l.i} className="border-t border-[var(--border)]"><td className="px-3 py-1.5">{l.i}</td><td className="px-3 py-1.5">{moeda(l.valor)}</td><td className="px-3 py-1.5">{l.venc}</td></tr>)}</tbody></table>
                            <p className="px-3 py-2 text-xs text-[var(--text-muted)]">Total: {moeda(lista.reduce((t, l) => t + l.valor, 0) - (n(pt.abatimento) ?? 0))}</p>
                          </div>
                        )}
                      </div>)
                    })()}
                    <div className="mt-3 flex items-center justify-end gap-4"><Btn disabled={salvarPlano.isPending} onClick={() => salvarPlano.mutate(i)}>{salvarPlano.isPending ? 'Salvando…' : 'Salvar plano'}</Btn><button onClick={() => confirm('Excluir este plano?') && setPlanos(planos.filter((_, j) => j !== i))} className="flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-red-500"><Trash2 size={13} /> Excluir plano</button></div>
                  </div>
                )}
              </div>
            )
          })}
        </div>)}

        {aba === 'Horas complementares' && (<div>
          <p className="text-xs text-[var(--text-muted)]">Horas de atividades complementares exigidas para concluir o curso.</p>
          <div className="max-w-[220px]"><Campo rot="Horas exigidas" v={f.horas_complementares} set={set('horas_complementares')} tipo="number" /></div>
        </div>)}

        {aba === 'Documentos de matrícula' && (<div>
          <div className="mb-3 flex items-center justify-between"><p className="text-xs text-[var(--text-muted)]">Documentos que o aluno precisa entregar para se matricular.</p>
            <Btn variant="ghost" onClick={() => setDocs([...docs, { nome: '', obrigatorio: true }])}><Plus size={14} /> Documento</Btn></div>
          {docs.length === 0 && <p className="rounded-xl bg-[var(--bg-card-hover)] p-6 text-center text-sm text-[var(--text-muted)]">Nenhum documento exigido.</p>}
          {docs.map((d, i) => (
            <div key={i} className="mb-1.5 grid grid-cols-[1fr_auto_auto] items-center gap-3">
              <Inp value={d.nome} placeholder="Ex.: RG, CPF, histórico do ensino médio" onChange={e => setDocs(docs.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))} />
              <Check v={d.obrigatorio} set={c => setDocs(docs.map((x, j) => j === i ? { ...x, obrigatorio: c } : x))}>Obrigatório</Check>
              <button aria-label="Remover" onClick={() => setDocs(docs.filter((_, j) => j !== i))} className="text-[var(--text-muted)] hover:text-red-500"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>)}
        </div>

        <div className="mt-6 flex justify-end gap-2 border-t border-[var(--border)] pt-4"><Btn variant="ghost" onClick={onClose}>Fechar</Btn><Btn variant="ghost" disabled={salvar.isPending} onClick={() => salvar.mutate(true)}>Salvar e fechar</Btn><Btn disabled={salvar.isPending} onClick={() => salvar.mutate(false)}>{salvar.isPending ? 'Salvando…' : 'Salvar curso'}</Btn></div>
      </>)}
    </Modal>
    </>
  )
}
