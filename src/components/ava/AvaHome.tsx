import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Info, ListChecks, Loader2, Monitor, Play, GraduationCap, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { AvaCarregando } from './AvaCarregando'
import { grupoDoCurso } from '../../utils/cursoNome'
import { avaCall, AVA_BG, haQuanto, periodoDisponivel, programaDe, type AvaAviso, type AvaCurso, type AvaCursoResumo } from './avaApi'

const GOLD = '#C9A84C'
const HERO_PADRAO = '/ava-hero-padrao.jpg'

const PALETAS = [
  ['#1f2a44', '#3b2f5c'], ['#17323a', '#2d5a52'], ['#40281f', '#6b3f2a'], ['#2a1f40', '#4a2d6b'], ['#33301a', '#5e5526'], ['#2b2b33', '#4a4a58'],
]

export function grupoDe(c: AvaCursoResumo): string {
  if (c.periodo) return c.periodo
  if (/semin[aá]rio/i.test(c.nome)) return 'Seminários'
  const m = c.nome.match(/\b(POS[A-Z]+)\s*\/\s*(T\d+)/i)
  return m ? `${m[1].toUpperCase()} · ${m[2].toUpperCase()}` : 'Outras'
}
function rotuloGrupo(g: string, grad = false) {
  const m = g.match(/^P(\d+)$/i)
  return m ? `${m[1]}º ${grad ? 'semestre' : 'período'}` : /^modular$/i.test(g) ? 'Modular' : g
}
const ordemGrupo = (g: string) => { const m = g.match(/^P(\d+)$/i); return m ? Number(m[1]) : 100 }

function Capa({ c, className = '' }: { c: AvaCursoResumo; className?: string }) {
  const g = grupoDe(c)
  const [c1, c2] = PALETAS[(g.length + (c.curso_area ?? '').length + ordemGrupo(g)) % PALETAS.length]
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: `linear-gradient(135deg,${c1},${c2})` }}>
      <span className="absolute -right-2 -bottom-5 text-[5.5rem] font-black leading-none select-none text-white/10">{ordemGrupo(g) < 100 ? `P${ordemGrupo(g)}` : ''}</span>
      <img src="/ficv-simbolo.png" alt="" className="absolute left-3 top-3 h-6 w-6 object-contain opacity-80" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
    </div>
  )
}

const pct = (c: AvaCursoResumo) => (c.total_aulas ? Math.min(100, Math.round((c.concluidas / c.total_aulas) * 100)) : 0)

type Programa = { key: string; label: string; nivel: string; cursos: AvaCursoResumo[] }

export function AvaHome({ nome }: { nome: string }) {
  const { programa: chave } = useParams()
  const q = useQuery({ queryKey: ['ava-cursos'], queryFn: () => avaCall<{ cursos: AvaCursoResumo[]; capas?: Record<string, string> }>('meus_cursos', { todos: window.location.search.includes('todos') }), staleTime: 120_000 })
  const qc = useQueryClient()
  const carregou = q.isSuccess
  useEffect(() => {
    if (!carregou) return
    try { if (Date.now() - Number(sessionStorage.getItem('ava_sync_moodle') ?? 0) < 6 * 3600_000) return } catch { /* sem storage */ }
    let vivo = true
    ;(async () => {
      let mudou = false, completo = false
      for (let i = 0; i < 30 && vivo; i++) {
        const r = await avaCall<{ restantes: number; importadas: number }>('sincronizar_moodle').catch(() => null)
        if (!r) break
        if (r.importadas) mudou = true
        if (!r.restantes) { completo = true; break }
      }
      if (completo) { try { sessionStorage.setItem('ava_sync_moodle', String(Date.now())) } catch { /* sem storage */ } }
      if (mudou && vivo) qc.invalidateQueries({ queryKey: ['ava-cursos'] })
    })()
    return () => { vivo = false }
  }, [qc, carregou])
  const [filtro, setFiltro] = useState<string>('todos')
  const cursos = q.data?.cursos ?? []

  const programas = useMemo(() => {
    const m = new Map<string, Programa>()
    for (const c of cursos) {
      const p = programaDe(c)
      m.set(p.key, { ...p, cursos: [...(m.get(p.key)?.cursos ?? []), c] })
    }
    // ativos primeiro (inscrito em alguma disciplina), depois o acesso mais recente
    const recente = (p: Programa) => p.cursos.reduce((mx, c) => (c.ultimo_acesso && c.ultimo_acesso > mx ? c.ultimo_acesso : mx), '')
    const ativo = (p: Programa) => p.cursos.some(c => c.inscrito)
    return [...m.values()].sort((a, b) => Number(ativo(b)) - Number(ativo(a)) || (recente(b) > recente(a) ? 1 : recente(b) < recente(a) ? -1 : 0) || a.nivel.localeCompare(b.nivel) || a.label.localeCompare(b.label))
  }, [cursos])
  const atual = chave ? programas.find(p => p.key === chave) : undefined
  const doPrograma = atual?.cursos ?? []

  const ehGrad = atual?.nivel !== 'Pós-graduação'
  const semestres = useMemo(() => [...new Set(doPrograma.map(c => c.semestre).filter(Boolean) as string[])].sort().reverse(), [doPrograma])
  // graduação: a mesma disciplina existe como cópia em cada semestre letivo no Moodle; mostra só a oferta mais recente
  const unicas = useMemo(() => (ehGrad ? semRepetidas(doPrograma) : doPrograma), [doPrograma, ehGrad])
  const visiveis = ehGrad ? unicas : doPrograma.filter(c => filtro === 'todos' || c.semestre === filtro)
  // semestre atual = período mais alto das disciplinas em que o aluno está inscrito na oferta mais recente;
  // vem primeiro, depois os demais do mais novo para o mais antigo
  const gradGrupos = useMemo(() => {
    const m = new Map<string, AvaCursoResumo[]>()
    for (const c of unicas) m.set(grupoDe(c), [...(m.get(grupoDe(c)) ?? []), c])
    const insc = doPrograma.filter(c => c.inscrito).sort((a, b) => (b.semestre ?? '').localeCompare(a.semestre ?? '') || ordemGrupo(grupoDe(b)) - ordemGrupo(grupoDe(a)))
    const atualG = insc[0] ? grupoDe(insc[0]) : null
    const lista = [...m.entries()].sort((a, b) => ordemGrupo(b[0]) - ordemGrupo(a[0]) || a[0].localeCompare(b[0]))
    return lista.sort((a, b) => Number(b[0] === atualG) - Number(a[0] === atualG)).map(([g, l]) => [g, l, g === atualG] as [string, AvaCursoResumo[], boolean])
  }, [unicas, doPrograma])
  // pós: semestre letivo (mais novo primeiro) → turma/período
  const grupos = useMemo(() => {
    const porSem = new Map<string, AvaCursoResumo[]>()
    for (const c of visiveis) porSem.set(c.semestre ?? 'sem', [...(porSem.get(c.semestre ?? 'sem') ?? []), c])
    return [...porSem.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([sem, lista]) => {
      const m = new Map<string, AvaCursoResumo[]>()
      for (const c of lista) m.set(grupoDe(c), [...(m.get(grupoDe(c)) ?? []), c])
      const itens = [...m.entries()].sort((a, b) => ordemGrupo(a[0]) - ordemGrupo(b[0]) || a[0].localeCompare(b[0]))
      return [sem, itens] as [string, [string, AvaCursoResumo[]][]]
    })
  }, [visiveis])
  const periodos = useMemo<Periodo[]>(() => {
    if (ehGrad) return gradGrupos.map(([g, l, cur]) => ({ key: g, label: rotuloPeriodo(g), cursos: l, atual: cur }))
    return grupos.flatMap(([sem, itens]) => itens.map(([g, l]) => ({ key: `${sem}|${g}`, label: `${rotuloPeriodo(g)}${sem === 'sem' ? '' : ` · ${sem}`}`, cursos: l, atual: false }))).map((p, i) => ({ ...p, atual: i === 0 }))
  }, [ehGrad, gradGrupos, grupos])
  const continuar = useMemo(
    () => [...(atual ? doPrograma : cursos)].filter(c => c.ultimo_acesso && pct(c) < 100).sort((a, b) => (b.ultimo_acesso! > a.ultimo_acesso! ? 1 : -1)),
    [cursos, doPrograma, atual],
  )
  const destaque = continuar[0]
  const capaDestaque = destaque ? q.data?.capas?.[grupoDoCurso(destaque.nome).chave] : undefined

  // um único curso: pula a tela de escolha
  if (q.data && !chave && programas.length === 1) return <Navigate to={`/ava/c/${programas[0].key}`} replace />
  if (q.data && chave && !atual) return <Navigate to="/ava" replace />

  return (
    <div className="min-h-dvh text-[var(--ava-text)] overflow-x-clip" style={{ background: AVA_BG }}>

      <main className="max-w-7xl mx-auto px-4 pb-16">
        {q.isLoading && <AvaCarregando compacto />}
        {q.isError && <p className="py-24 text-center text-sm text-[var(--ava-muted)]">{(q.error as Error).message}</p>}

        {q.data && cursos.length === 0 && (
          <div className="py-24 text-center text-[var(--ava-muted)]">
            <GraduationCap className="w-10 h-10 mx-auto mb-3 opacity-60" />
            <p className="text-sm">Nenhuma disciplina disponível para você ainda.</p>
          </div>
        )}

        {q.data && cursos.length > 0 && atual && (
          <Programa key={atual.key} atual={atual} periodos={periodos} temOutros={programas.length > 1} destaque={destaque} capas={q.data?.capas ?? {}} />
        )}

        {q.data && cursos.length > 0 && !chave && (
          <>
            {destaque ? (
              <section className="relative left-1/2 -translate-x-1/2 w-screen -mt-px overflow-hidden text-white" style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
                <div aria-hidden className={`absolute inset-0 bg-cover bg-center bg-no-repeat`} style={{ backgroundImage: `url(${capaDestaque ?? HERO_PADRAO})` }} />
                <div className="absolute inset-0" style={{ background: capaDestaque ? 'linear-gradient(90deg,rgba(13,20,49,.95) 0%,rgba(13,20,49,.7) 42%,rgba(13,20,49,.15) 100%)' : 'linear-gradient(90deg,rgba(13,20,49,.96) 0%,rgba(13,20,49,.82) 45%,rgba(13,20,49,.55) 100%)' }} />
        <div className="absolute inset-0 bg-[#0d1431]/30 sm:hidden" />
                <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--ava-bg)] to-transparent opacity-30" />
                                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-24 min-h-[320px] sm:min-h-[460px] flex flex-col justify-end">
                  <p className="text-sm text-white/70">Olá{nome ? `, ${nome}` : ''}</p>
                  <span className="ava-mono text-[11px] sm:text-xs text-[#E9B64A] mt-4">Continuar assistindo</span>
                  <h2 className="text-3xl sm:text-6xl font-extrabold uppercase leading-[1.05] tracking-tight mt-2 max-w-3xl">{destaque.titulo}</h2>
                  <p className="text-sm sm:text-base text-white/80 mt-3">{[programaDe(destaque).label, destaque.periodo ? rotuloPeriodo(destaque.periodo) : '', `${pct(destaque)}% concluído`].filter(Boolean).join(' · ')}</p>
                  <div className="h-1 w-full max-w-md rounded-full bg-white/20 mt-4 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct(destaque)}%`, background: '#E9B64A' }} /></div>
                  <div className="flex flex-wrap items-center gap-3 mt-6">
                    <Link to={`/ava/curso/${destaque.id}`} className="inline-flex items-center gap-2 bg-white text-[#0d1431] text-base font-bold rounded-full px-7 py-3.5 hover:bg-[#E9B64A] transition-colors"><Play className="w-5 h-5 fill-current" /> Retomar</Link>
                    <Link to={`/ava/c/${programaDe(destaque).key}`} className="inline-flex items-center gap-2 bg-white/15 backdrop-blur text-white text-base font-semibold rounded-full px-6 py-3.5 hover:bg-white/25 transition-colors"><Info className="w-5 h-5" /> Ver curso</Link>
                  </div>
                </div>
              </section>
            ) : (
              <>
                <h1 className="text-2xl font-semibold mt-6">Olá{nome ? `, ${nome}` : ''}</h1>
                <p className="text-sm text-[var(--ava-muted)] mt-1">Escolha o curso que você quer estudar.</p>
              </>
            )}

            {(
              <section className="mt-8">
                <h3 className="text-base font-semibold mb-3">Meus cursos</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {programas.map(p => <CartaoPrograma key={p.key} p={p} />)}
                </div>
              </section>
            )}

          </>
        )}
      </main>
    </div>
  )
}

function CartaoPrograma({ p }: { p: Programa }) {
  const total = p.cursos.reduce((n, c) => n + c.total_aulas, 0)
  const feitas = p.cursos.reduce((n, c) => n + c.concluidas, 0)
  const pr = total ? Math.min(100, Math.round((feitas / total) * 100)) : 0
  return (
    <Link to={`/ava/c/${p.key}`} className="group relative block rounded-3xl overflow-hidden border border-white/10 shadow-sm hover:shadow-xl hover:border-[#C9A84C]/60 transition-colors">
      <Capa c={p.cursos[0]} className="aspect-[4/5] sm:aspect-[3/4]" />
      <div className="absolute inset-0 p-6 flex flex-col justify-end text-white">
        <span className="text-[10px] uppercase tracking-widest text-[#E0BF6A]">{p.nivel}</span>
        <h3 className="text-xl font-semibold uppercase leading-snug mt-2 line-clamp-2 h-[3.5rem]">{p.label}</h3>
        <p className="text-sm text-white/75 mt-3 flex items-center gap-1">{p.cursos.length} disciplinas{pr > 0 ? ` · ${pr}% concluído` : ''} <ChevronRight className="w-3.5 h-3.5 ml-auto" /></p>
        <p className="text-xs text-white/60 mt-4 pt-3 border-t border-white/15 leading-relaxed whitespace-pre-line mb-1 min-h-[3.9rem]">{periodoDisponivel(p.cursos).replace(' · ', '\n')}</p>
      </div>
      {pr > 0 && <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20"><div className="h-full" style={{ width: `${pr}%`, background: pr >= 100 ? '#22c55e' : GOLD }} /></div>}
    </Link>
  )
}

function CartaoCurso({ c, className = '', grad = false }: { c: AvaCursoResumo; className?: string; grad?: boolean }) {
  const p = pct(c)
  const concluida = c.total_aulas > 0 && c.concluidas >= c.total_aulas
  const andamento = !concluida && (c.concluidas > 0 || !!c.ultimo_acesso)
  const periodo = periodoDisponivel([c])
  const rotulo = grad ? [rotuloGrupo(grupoDe(c), true), c.semestre].filter(Boolean).join(' · ') : rotuloGrupo(grupoDe(c))
  return (
    <Link to={`/ava/curso/${c.id}`} className={`group relative block rounded-3xl overflow-hidden border shadow-sm hover:shadow-xl hover:border-[#C9A84C]/60 transition-colors ${concluida ? 'border-[#C9A84C]/50' : 'border-white/10'} ${className}`}>
      <Capa c={c} className="aspect-[4/5] sm:aspect-[3/4]" />
      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
        <span className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center"><Play className="w-5 h-5 text-black fill-black ml-0.5" /></span>
      </div>
      {concluida && <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide" style={{ background: GOLD, color: '#111' }}><CheckCircle2 className="w-3 h-3" /> Concluída</span>}
      {andamento && <span className="absolute top-3 right-3 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide bg-black/55 text-[#E0BF6A] border border-[#C9A84C]/40">Em andamento</span>}
      <div className="absolute inset-0 p-5 flex flex-col justify-end text-white">
        <span className="text-[10px] uppercase tracking-widest text-[#E0BF6A] truncate">{rotulo}</span>
        <h4 className="text-lg font-semibold uppercase leading-snug mt-2 line-clamp-2 h-[3.1rem]">{c.titulo}</h4>
        <p className="text-sm mt-3" style={{ color: concluida ? '#E0BF6A' : 'rgba(255,255,255,.75)' }}>
          {c.total_aulas === 0 ? 'Sem videoaulas'
            : concluida ? `${c.total_aulas} de ${c.total_aulas} aulas assistidas`
            : c.concluidas > 0 ? `${c.concluidas} de ${c.total_aulas} aulas · ${p}%`
            : `${c.total_aulas} ${c.total_aulas === 1 ? 'aula' : 'aulas'} · não iniciada`}
        </p>
        <p className="text-xs text-white/60 mt-4 pt-3 border-t border-white/15 leading-relaxed whitespace-pre-line mb-1 min-h-[3.9rem]">{periodo.replace(' · ', '\n')}</p>
      </div>
      <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20"><div className="h-full" style={{ width: `${p}%`, background: concluida ? '#22c55e' : GOLD }} /></div>
    </Link>
  )
}

const normTitulo = (t: string) => t.split(/\s+-\s+/)[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
const contem = (a: string[], b: string[]) => {
  const [curto, longo] = a.length <= b.length ? [a, b] : [b, a]
  for (let i = 0; i + curto.length <= longo.length; i++) if (curto.every((w, j) => longo[i + j] === w)) return true
  return false
}
/** Mesma disciplina no mesmo período em semestres letivos diferentes: fica a oferta mais recente. */
function semRepetidas(cursos: AvaCursoResumo[]): AvaCursoResumo[] {
  const ord = [...cursos].sort((a, b) => (b.semestre ?? '').localeCompare(a.semestre ?? ''))
  const mantidos: AvaCursoResumo[] = []
  for (const c of ord) {
    const t = normTitulo(c.titulo)
    const igual = mantidos.some(m => m.periodo === c.periodo && m.semestre !== c.semestre && contem(normTitulo(m.titulo), t))
    if (!igual) mantidos.push(c)
  }
  return mantidos
}

type Periodo = { key: string; label: string; cursos: AvaCursoResumo[]; atual: boolean }
const rotuloPeriodo = (g: string) => { const m = g.match(/^P(\d+)$/i); return m ? `${m[1]}º Período` : rotuloGrupo(g) }
const dCurta = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
function faixa(cs: AvaCursoResumo[]): string {
  const ini = cs.map(c => c.inicio).filter(Boolean).sort()[0]
  const fins = cs.map(c => c.fim).filter(Boolean).sort()
  const fim = fins[fins.length - 1]
  return ini && fim ? `${dCurta(ini)} a ${dCurta(fim)}` : ini ? `Início ${dCurta(ini)}` : ''
}
const concluida = (c: AvaCursoResumo) => c.total_aulas > 0 && c.concluidas >= c.total_aulas

function Programa({ atual, periodos, temOutros, destaque, capas }: { atual: Programa; periodos: Periodo[]; temOutros: boolean; destaque?: AvaCursoResumo; capas: Record<string, string> }) {
  const [sel, setSel] = useState<string | null>(null)
  const [aba, setAba] = useState<'disc' | 'det'>('disc')
  const ativo = periodos.find(p => p.key === sel) ?? periodos.find(p => p.atual) ?? periodos[0]
  const turma = [...new Set(atual.cursos.map(c => c.semestre).filter(Boolean) as string[])].sort().reverse()[0]
  const capa = atual.cursos.map(c => capas[grupoDoCurso(c.nome).chave]).find(Boolean)
  const feitas = ativo ? ativo.cursos.filter(concluida).length : 0
  const pctP = ativo?.cursos.length ? Math.round((feitas / ativo.cursos.length) * 100) : 0
  const primeiro = atual.cursos.find(c => c.inscrito) ?? atual.cursos[0]
  const avisos = useQuery({ queryKey: ['ava-avisos', primeiro?.id], enabled: !!primeiro, queryFn: () => avaCall<{ avisos: AvaAviso[] }>('avisos_listar', { curso_id: primeiro.id }), staleTime: 300_000 })
  const lista = avisos.data?.avisos ?? []

  return (
    <div>
      <section className="relative left-1/2 -translate-x-1/2 w-screen mb-8 overflow-hidden text-white" style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
        <div aria-hidden className={`absolute inset-0 bg-cover bg-center bg-no-repeat`} style={{ backgroundImage: `url(${capa ?? HERO_PADRAO})` }} />
        <div className="absolute inset-0" style={{ background: capa ? 'linear-gradient(90deg,rgba(13,20,49,.95) 0%,rgba(13,20,49,.7) 42%,rgba(13,20,49,.15) 100%)' : 'linear-gradient(90deg,rgba(13,20,49,.96) 0%,rgba(13,20,49,.82) 45%,rgba(13,20,49,.55) 100%)' }} />
        <div className="absolute inset-0 bg-[#0d1431]/30 sm:hidden" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-12 sm:pb-20 min-h-[360px] sm:min-h-[500px] flex flex-col">
          {temOutros
            ? <Link to="/ava" className="inline-flex items-center gap-1 text-sm text-white/80 hover:text-white -ml-1 py-1 self-start"><ChevronLeft className="w-5 h-5" /> Meus cursos</Link>
            : <Link to="/aluno" className="inline-flex items-center gap-1 text-sm text-white/80 hover:text-white -ml-1 py-1 self-start"><ChevronLeft className="w-5 h-5" /> Portal do Aluno</Link>}
          <div className="mt-auto pt-10 max-w-2xl">
          <p className="ava-mono text-[13px] sm:text-sm text-white/80">{atual.nivel} em</p>
          <h1 className="text-4xl sm:text-6xl font-extrabold uppercase leading-[1.02] tracking-tight mt-2">{atual.label}</h1>
          <div className="flex flex-wrap gap-2.5 mt-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-4 py-2 text-sm font-medium"><Monitor className="w-4 h-4" /> Online</span>
            {turma && <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-4 py-2 text-sm font-medium"><Users className="w-4 h-4" /> Turma {turma}</span>}
          </div>
          {periodos.length > 0 && (
            <div className="mt-7 max-w-sm">
              <label htmlFor="ava-periodo" className="text-sm font-semibold">Selecione o período</label>
              <div className="relative mt-2">
                <select id="ava-periodo" value={ativo?.key} onChange={e => setSel(e.target.value)}
                  className="w-full appearance-none rounded-2xl border border-white/20 bg-white px-4 py-3.5 pr-11 text-base font-medium text-[#0d1431] outline-none">
                  {periodos.map(p => <option key={p.key} value={p.key}>{p.label}{p.atual ? ' · atual' : ''}</option>)}
                </select>
                <ChevronDown className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[#0d1431]" />
              </div>
            </div>
          )}
          </div>
        </div>
      </section>

      {lista.length > 0 && (
        <section className="pb-6">
          <h2 className="text-lg font-bold">Avisos <span className="text-sm font-normal text-[var(--ava-muted)]">{lista.length}</span></h2>
          <div className="flex gap-4 overflow-x-auto mt-3 pb-2 snap-x [scrollbar-width:none]">
            {lista.slice(0, 8).map(a => (
              <div key={a.id} className="snap-start shrink-0 w-[min(88vw,380px)] rounded-3xl border border-[var(--ava-line)] bg-[var(--ava-panel)] p-5">
                <p className="text-xs text-[var(--ava-muted)]">{a.autor_nome ?? 'FICV'} · {haQuanto(a.criado_em)}</p>
                <p className="text-base font-bold mt-1.5 leading-snug">{a.titulo}</p>
                <p className="text-sm text-[var(--ava-soft)] mt-1.5 line-clamp-3 whitespace-pre-line">{a.texto}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="border-b border-[var(--ava-line)] flex gap-6 text-[15px] overflow-x-auto [scrollbar-width:none]">
        {([['disc', 'Disciplinas', BookOpen], ['det', 'Detalhes do curso', Info]] as const).map(([k, t, Ic]) => (
          <button key={k} onClick={() => setAba(k)} className="inline-flex items-center gap-2 pb-3 -mb-px border-b-[3px] whitespace-nowrap font-semibold"
            style={aba === k ? { borderColor: 'var(--ava-text)', color: 'var(--ava-text)' } : { borderColor: 'transparent', color: 'var(--ava-soft)' }}><Ic className="w-[18px] h-[18px]" /> {t}</button>
        ))}
        <Link to="/aluno?aba=notas" className="inline-flex items-center gap-2 pb-3 -mb-px border-b-[3px] border-transparent whitespace-nowrap font-semibold text-[var(--ava-soft)] hover:text-[var(--ava-text)]"><ListChecks className="w-[18px] h-[18px]" /> Mural de notas</Link>
      </div>

      {aba === 'disc' && ativo && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 mt-8">
          <section>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
              <div>
                <h2 className="text-3xl font-extrabold uppercase tracking-tight">{ativo.label}</h2>
                {faixa(ativo.cursos) && <p className="text-sm text-[var(--ava-muted)] mt-1">{faixa(ativo.cursos)}</p>}
              </div>
              <div className="flex-1 min-w-[220px] max-w-md">
                <div className="flex justify-between text-sm text-[var(--ava-soft)]"><span>{feitas} de {ativo.cursos.length} {ativo.cursos.length === 1 ? 'disciplina concluída' : 'disciplinas concluídas'}</span><span className="font-semibold text-[var(--ava-text)]">{pctP}%</span></div>
                <div className="h-1.5 rounded-full bg-[var(--ava-surface)] mt-2 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pctP}%`, background: pctP >= 100 ? '#22c55e' : 'var(--ava-text)' }} /></div>
              </div>
            </div>
            <div className="mt-6 space-y-4">
              {ativo.cursos.map(c => <DisciplinaItem key={c.id} c={c} />)}
            </div>
          </section>
          <aside className="space-y-4">
            {destaque && (
              <Link to={`/ava/curso/${destaque.id}`} className="block rounded-3xl p-6 text-white relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
                <p className="ava-mono text-[11px] text-[#E9B64A]">Continue de onde parou</p>
                <p className="text-lg font-bold uppercase leading-snug mt-2">{destaque.titulo}</p>
                <p className="text-sm text-white/70 mt-1">{pct(destaque)}% concluído</p>
                <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#E9B64A] text-[#0d1431] text-sm font-bold px-5 py-2.5"><Play className="w-4 h-4 fill-current" /> Retomar</span>
              </Link>
            )}
          </aside>
        </div>
      )}

      {aba === 'det' && (
        <div className="mt-8 max-w-2xl rounded-3xl border border-[var(--ava-line)] bg-[var(--ava-panel)] p-6 space-y-3 text-sm">
          {([['Curso', atual.label], ['Nível', atual.nivel], ['Modalidade', 'Online'], ['Turma', turma ?? '—'], ['Disciplinas', String(atual.cursos.length)],
            ['Aulas concluídas', `${atual.cursos.reduce((n, c) => n + c.concluidas, 0)} de ${atual.cursos.reduce((n, c) => n + c.total_aulas, 0)}`],
            ['Acesso', periodoDisponivel(atual.cursos) || '—']] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-6 border-b border-[var(--ava-line)] pb-3 last:border-0 last:pb-0"><span className="text-[var(--ava-muted)]">{k}</span><span className="font-semibold text-right">{v}</span></div>
          ))}
        </div>
      )}
      <div className="h-8" />
    </div>
  )
}

function DisciplinaItem({ c }: { c: AvaCursoResumo }) {
  const [aberta, setAberta] = useState(false)
  const p = pct(c)
  const feita = concluida(c)
  const q = useQuery({ queryKey: ['ava-curso', String(c.id)], enabled: aberta, queryFn: () => avaCall<AvaCurso>('curso', { curso_id: c.id }), staleTime: 120_000 })
  const unidades = useMemo(() => {
    if (!q.data) return []
    const ok = new Set(q.data.progresso.filter(x => x.concluida).map(x => x.aula_id))
    return q.data.secoes.map(s => {
      const aulas = q.data!.aulas.filter(a => a.secao_id === s.id)
      const feitas = aulas.filter(a => ok.has(a.id)).length
      return { s, aulas, feitas, pend: aulas.find(a => !ok.has(a.id)) ?? aulas[0] }
    }).filter(u => u.aulas.length)
  }, [q.data])
  return (
    <div className="rounded-3xl border border-[var(--ava-line)] bg-[var(--ava-panel)] overflow-hidden">
      <button onClick={() => setAberta(a => !a)} className="w-full flex items-center gap-4 p-5 text-left">
        <span className="w-12 h-12 shrink-0 rounded-2xl grid place-items-center" style={{ background: feita ? 'rgba(34,197,94,.15)' : 'var(--ava-surface)', color: feita ? '#16a34a' : 'var(--ava-soft)' }}>{feita ? <CheckCircle2 className="w-6 h-6" /> : <BookOpen className="w-6 h-6" />}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg font-bold uppercase leading-snug">{c.titulo}</span>
          <span className="block text-sm text-[var(--ava-muted)] mt-0.5">{c.total_aulas === 0 ? 'Sem videoaulas' : feita ? 'Disciplina concluída' : `${c.concluidas} de ${c.total_aulas} aulas concluídas`}{c.professor ? ` · ${c.professor}` : ''}</span>
        </span>
        <span className="hidden sm:flex items-center gap-3 shrink-0 w-52">
          <span className="flex-1 h-1.5 rounded-full bg-[var(--ava-surface)] overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${p}%`, background: feita ? '#22c55e' : 'var(--ava-text)' }} /></span>
          <span className="text-sm font-semibold w-10 text-right">{p}%</span>
        </span>
        <ChevronDown className={`w-5 h-5 shrink-0 text-[var(--ava-soft)] transition-transform ${aberta ? 'rotate-180' : ''}`} />
      </button>
      {aberta && (
        <div className="px-5 pb-5">
          <div className="rounded-2xl border border-[var(--ava-line)] overflow-hidden divide-y divide-[var(--ava-line)]">
            {q.isLoading && <div className="p-5 text-sm text-[var(--ava-muted)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando as unidades…</div>}
            {q.isError && <div className="p-5 text-sm text-[var(--ava-muted)]">Não foi possível carregar agora.</div>}
            {unidades.map((u, i) => {
              const ok = u.feitas === u.aulas.length
              return (
                <Link key={u.s.id} to={`/ava/curso/${c.id}/aula/${u.pend.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-[var(--ava-surface)] transition-colors">
                  <span className="w-9 h-9 shrink-0 rounded-full grid place-items-center text-sm font-bold" style={ok ? { background: 'rgba(34,197,94,.15)', color: '#16a34a' } : { background: 'var(--ava-text)', color: 'var(--ava-panel)' }}>{ok ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs text-[var(--ava-muted)]">Unidade {i + 1} · {ok ? 'Concluída' : u.feitas > 0 ? 'Em andamento' : 'Liberada'}</span>
                    <span className="block text-[15px] font-semibold uppercase leading-snug">{u.s.nome}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold shrink-0">Acessar <ArrowRight className="w-4 h-4" /></span>
                </Link>
              )
            })}
          </div>
          <Link to={`/ava/curso/${c.id}`} className="inline-flex mt-4 rounded-full px-5 py-2.5 text-sm font-bold bg-[var(--ava-text)] text-[var(--ava-panel)]">Abrir disciplina</Link>
        </div>
      )}
    </div>
  )
}
