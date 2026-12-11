/**
 * Gestão do AVA por curso: cada curso (Teologia EAD, Direito, Pós · LC...) é um card com capa, nome, turma atual e situação.
 * Entrar no card abre o curso inteiro, com as abas de período e as disciplinas; clicar numa disciplina abre o editor.
 * O curso é calculado pelo nome da disciplina no Moodle (utils/cursoNome.ts); capa, nome e ativo/inativo ficam em ava_programas.
 */
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ImagePlus, LayoutGrid, List, Loader2, Pencil, Plus, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { showError, showSuccess } from '@/utils/toast'
import { grupoDoCurso, ordemAba } from '@/utils/cursoNome'
import { Btn, CAMPO, Inp } from '../cpa/cpaUi'
import { gestaoCall, type CursoLinha, type Eu, type ProgramaMeta } from './gestaoApi'
import { Modal, Rot } from './ui'

type Disc = CursoLinha & { chave: string; aba: string; sem: string | null }
type Card = { chave: string; nome: string; capa: string | null; ativoManual: boolean | null; ativo: boolean; discs: Disc[]; turma: string | null; publicadas: number; videos: number; duvidas: number }

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const GRADIENTES = [['#1d4ed8', '#0ea5e9'], ['#7c3aed', '#ec4899'], ['#047857', '#10b981'], ['#b45309', '#f59e0b'], ['#be123c', '#fb7185'], ['#0f766e', '#22d3ee']]
const gradiente = (chave: string) => { let h = 0; for (const c of chave) h = (h * 31 + c.charCodeAt(0)) >>> 0; const [x, y] = GRADIENTES[h % GRADIENTES.length]; return `linear-gradient(135deg, ${x}, ${y})` }

function montarCards(cursos: CursoLinha[], metas: ProgramaMeta[]): Card[] {
  const meta = new Map(metas.map((m) => [m.chave, m]))
  const grupos = new Map<string, { nome: string; discs: Disc[] }>()
  for (const c of cursos) {
    const g = grupoDoCurso(c.nome ?? c.titulo)
    const chave = c.programa_chave || g.chave
    const aba = c.programa_chave ? (c.periodo || 'Geral') : g.aba
    const d: Disc = { ...c, chave, aba, sem: (c.programa_chave ? c.semestre : g.semestre) ?? c.semestre }
    const e = grupos.get(chave) ?? { nome: c.programa_chave ? (meta.get(chave)?.nome ?? chave) : g.nome, discs: [] }
    e.discs.push(d); grupos.set(chave, e)
  }
  // curso criado pela equipe que ainda não tem disciplina
  for (const m of metas) if (!grupos.has(m.chave) && m.nome) grupos.set(m.chave, { nome: m.nome, discs: [] })
  const sems = [...new Set(cursos.map((c) => c.semestre).filter((x): x is string => !!x && /^\d{4}\.\d$/.test(x)))].sort().reverse().slice(0, 2)
  const cards = [...grupos.entries()].map(([chave, g]): Card => {
    const m = meta.get(chave)
    const auto = g.discs.length === 0 ? true : g.discs.some((d) => d.sem && sems.includes(d.sem))
    const ultimo = [...new Set(g.discs.map((d) => d.sem).filter(Boolean) as string[])].sort().reverse()[0] ?? null
    return {
      chave, nome: m?.nome || g.nome, capa: m?.capa_url ?? null, ativoManual: m?.ativo ?? null, ativo: m?.ativo ?? auto, discs: g.discs, turma: ultimo,
      publicadas: g.discs.filter((d) => d.publicado).length, videos: g.discs.reduce((s, d) => s + d.videos, 0), duvidas: g.discs.reduce((s, d) => s + d.abertas, 0),
    }
  })
  return cards.sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome))
}

export function CursosGestao({ eu, cursoSel, onSel, onAbrir }: { eu: Eu; cursoSel: string | null; onSel: (c: string | null) => void; onAbrir: (id: number) => void }) {
  const q = useQuery({ queryKey: ['ava-gestao-cursos'], queryFn: () => gestaoCall<{ cursos: CursoLinha[]; programas: ProgramaMeta[] }>('cursos_listar') })
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const [modo, setModoState] = useState<'cards' | 'lista'>(() => { try { return localStorage.getItem('ava_cursos_modo') === 'cards' ? 'cards' : 'lista' } catch { return 'lista' } })
  const setModo = (m: 'cards' | 'lista') => { setModoState(m); try { localStorage.setItem('ava_cursos_modo', m) } catch { /* sem armazenamento: segue só nesta sessão */ } }
  const cards = useMemo(() => montarCards(q.data?.cursos ?? [], q.data?.programas ?? []), [q.data])
  if (q.isLoading) return <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>
  if (q.isError) return <p className="py-10 text-sm text-[var(--danger)]">{(q.error as Error).message}</p>
  if (!cards.length) return <p className="py-16 text-center text-sm text-[var(--text-muted)]">Nenhuma disciplina disponível para você. Peça à coordenação para vincular suas disciplinas.</p>
  const sel = cursoSel ? cards.find((c) => c.chave === cursoSel) : null
  if (sel) return <CursoPagina card={sel} eu={eu} onVoltar={() => onSel(null)} onAbrir={onAbrir} />

  const achadas = busca.trim() ? cards.flatMap((c) => c.discs.filter((d) => norm(`${d.titulo} ${d.professor ?? ''} ${c.nome}`).includes(norm(busca))).map((d) => ({ d, c }))) : []
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" /><Inp placeholder="Buscar curso, disciplina ou professor" value={busca} onChange={(e) => setBusca(e.target.value)} className="!pl-9" /></div>
        {eu.gestor && <button type="button" onClick={() => setNovo(true)} className="ml-auto flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary/30 hover:opacity-90"><Plus size={16} className="mr-2" /> Novo curso</button>}
        <div className="flex rounded-lg bg-[var(--bg-card-hover)] p-0.5" role="group" aria-label="Modo de visualização">
          {([['cards', 'Cards', LayoutGrid], ['lista', 'Lista', List]] as const).map(([k, nome, I]) => (
            <button key={k} type="button" onClick={() => setModo(k)} aria-pressed={modo === k} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${modo === k ? 'bg-primary text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}><I size={14} />{nome}</button>
          ))}
        </div>
      </div>
      {busca.trim() ? (
        <div className="glass-card divide-y divide-[var(--border)] overflow-hidden">
          {achadas.length === 0 && <p className="p-6 text-sm text-center text-[var(--text-muted)]">Nada encontrado.</p>}
          {achadas.slice(0, 80).map(({ d, c }) => (
            <button key={d.id} onClick={() => onAbrir(d.id)} className="w-full text-left px-4 py-3 hover:bg-[var(--bg-card-hover)]">
              <p className="font-medium uppercase truncate">{d.titulo}</p>
              <p className="text-xs text-[var(--text-muted)] truncate">{[c.nome, d.aba !== 'Geral' ? d.aba : null, d.sem].filter(Boolean).join(' · ')}{d.professor ? ` · Prof. ${d.professor}` : ''}</p>
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="text-xs text-[var(--text-muted)]">{cards.length} {cards.length === 1 ? 'curso' : 'cursos'} · {cards.reduce((s, c) => s + c.discs.length, 0)} disciplinas</p>
          {modo === 'lista' ? (
            <div className="space-y-2">
              {cards.map((c) => (
                <button key={c.chave} onClick={() => onSel(c.chave)} className="glass-card w-full text-left flex items-center gap-4 p-3 hover:bg-[var(--bg-card-hover)]" style={!c.ativo ? { opacity: 0.7 } : undefined}>
                  <div className="h-14 w-24 shrink-0 rounded-lg" style={c.capa ? { background: `center / cover no-repeat url(${c.capa})` } : { background: gradiente(c.chave) }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold truncate">{c.nome}</p>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={c.ativo ? { background: 'rgba(35,134,54,.15)', color: 'var(--success-text)' } : { background: 'rgba(120,120,120,.2)', color: 'var(--text-muted)' }}>{c.ativo ? 'Ativo' : 'Inativo'}</span>
                      {c.duvidas > 0 && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold bg-primary/15 text-primary">{c.duvidas} {c.duvidas === 1 ? 'dúvida' : 'dúvidas'}</span>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">{[c.turma ? `Turma mais recente: ${c.turma}` : 'Sem turma identificada', `${c.discs.length} disciplinas`, `${c.publicadas} publicadas`, `${c.videos} vídeos`].join(' · ')}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((c) => (
              <button key={c.chave} onClick={() => onSel(c.chave)} className="glass-card overflow-hidden text-left transition-transform hover:-translate-y-0.5" style={!c.ativo ? { opacity: 0.7 } : undefined}>
                <div className="h-32 w-full flex items-end p-3" style={c.capa ? { background: `center / cover no-repeat url(${c.capa})` } : { background: gradiente(c.chave) }}>
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-black/55 text-white">{c.ativo ? 'Ativo' : 'Inativo'}</span>
                </div>
                <div className="p-4 space-y-1">
                  <p className="font-semibold leading-tight">{c.nome}</p>
                  <p className="text-xs text-[var(--text-muted)]">{c.turma ? `Turma mais recente: ${c.turma}` : 'Sem turma identificada'}</p>
                  <p className="text-xs text-[var(--text-muted)]">{c.discs.length} disciplinas · {c.publicadas} publicadas · {c.videos} vídeos</p>
                  {c.duvidas > 0 && <p className="text-xs font-semibold text-primary">{c.duvidas} {c.duvidas === 1 ? 'dúvida aguardando' : 'dúvidas aguardando'}</p>}
                </div>
              </button>
            ))}
          </div>
          )}
        </>
      )}
      {novo && <EditarCurso card={null} existentes={cards.map((c) => c.chave)} onClose={() => setNovo(false)} onCriado={(chave) => { setNovo(false); onSel(chave) }} />}
    </div>
  )
}

function CursoPagina({ card, eu, onVoltar, onAbrir }: { card: Card; eu: Eu; onVoltar: () => void; onAbrir: (id: number) => void }) {
  const abas = useMemo(() => [...new Set(card.discs.map((d) => d.aba))].sort((x, y) => ordemAba(x) - ordemAba(y) || x.localeCompare(y)), [card])
  const recente = [...card.discs].sort((x, y) => String(y.sem ?? '').localeCompare(String(x.sem ?? '')))[0]?.aba
  const [aba, setAba] = useState<string>(recente && abas.includes(recente) ? recente : abas[0] ?? 'Geral')
  const [nova, setNova] = useState(false)
  const semestres = useMemo(() => [...new Set(card.discs.filter((d) => d.aba === aba).map((d) => d.sem).filter(Boolean) as string[])].sort().reverse(), [card, aba])
  const [sem, setSem] = useState('todos')
  const [situacao, setSituacao] = useState<'todas' | 'publicada' | 'rascunho' | 'duvidas'>('todas')
  const [editar, setEditar] = useState(false)
  const lista = card.discs.filter((d) => d.aba === aba && (sem === 'todos' || d.sem === sem) &&
    (situacao === 'todas' || (situacao === 'publicada' ? d.publicado : situacao === 'rascunho' ? !d.publicado : d.abertas > 0)))
    .sort((x, y) => String(y.sem ?? '').localeCompare(String(x.sem ?? '')) || x.titulo.localeCompare(y.titulo))
  return (
    <div className="space-y-5">
      <button onClick={onVoltar} className="flex items-center gap-1 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)]"><ChevronLeft size={16} /> Cursos</button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-14 w-24 shrink-0 rounded-lg" style={card.capa ? { background: `center / cover no-repeat url(${card.capa})` } : { background: gradiente(card.chave) }} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold tracking-tight text-[var(--text-main)]">{card.nome}</h3>
              <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={card.ativo ? { background: 'rgba(35,134,54,.15)', color: 'var(--success-text)' } : { background: 'rgba(120,120,120,.2)', color: 'var(--text-muted)' }}>{card.ativo ? 'Ativo' : 'Inativo'}</span>
            </div>
            <p className="text-sm text-[var(--text-muted)]">{card.turma ? `Turma mais recente: ${card.turma} · ` : ''}{card.discs.length} disciplinas · {card.publicadas} publicadas · {card.videos} vídeos</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {eu.gestor && <Btn variant="outline" size="sm" onClick={() => setEditar(true)}><Pencil size={14} className="mr-1.5" /> Editar curso</Btn>}
          {eu.gestor && <button type="button" onClick={() => setNova(true)} className="flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary/30 hover:opacity-90"><Plus size={16} className="mr-2" /> Nova disciplina</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {abas.map((a) => (
          <button key={a} type="button" onClick={() => { setAba(a); setSem('todos') }} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-all ${aba === a ? 'bg-primary/10 font-bold text-primary' : 'text-[var(--text-muted)] hover:bg-white/5'}`}>
            {a === 'Geral' ? 'Sem período' : a} <span className="opacity-70">({card.discs.filter((d) => d.aba === a).length})</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {semestres.length > 1 && <select value={sem} onChange={(e) => setSem(e.target.value)} className={`${CAMPO} !w-auto`}><option value="todos">Todos os semestres</option>{semestres.map((s) => <option key={s}>{s}</option>)}</select>}
        <select value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)} className={`${CAMPO} !w-auto`}><option value="todas">Todas</option><option value="publicada">Publicadas</option><option value="rascunho">Rascunhos</option><option value="duvidas">Com dúvidas abertas</option></select>
      </div>
      <div className="space-y-2">
        {lista.length === 0 && <div className="glass-card p-10 text-center text-sm text-[var(--text-muted)]">Nenhuma disciplina neste filtro.</div>}
        {lista.map((c) => (
          <button key={c.id} onClick={() => onAbrir(c.id)} className="glass-card w-full text-left flex items-center gap-4 p-3 px-4 hover:bg-[var(--bg-card-hover)]">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2"><p className="font-semibold uppercase truncate">{c.titulo}</p><span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={c.publicado ? { background: 'rgba(35,134,54,.15)', color: 'var(--success-text)' } : { background: 'rgba(180,83,9,.15)', color: 'var(--warning)' }}>{c.publicado ? 'Publicada' : 'Rascunho'}</span></div>
              <p className="text-xs text-[var(--text-muted)] truncate">{[c.sem, c.professor ? `Prof. ${c.professor}` : 'sem professor'].filter(Boolean).join(' · ')}</p>
            </div>
            <span className="text-xs text-[var(--text-muted)] hidden sm:block">{c.videos} vídeos</span>
            {c.abertas > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">{c.abertas} {c.abertas === 1 ? 'dúvida' : 'dúvidas'}</span>}
          </button>
        ))}
      </div>
      {card.discs.length === 0 && <p className="text-sm text-center text-[var(--text-muted)]">Este curso ainda não tem disciplinas. Use "Nova disciplina" para começar.</p>}
      {editar && <EditarCurso card={card} existentes={[]} onClose={() => setEditar(false)} />}
      {nova && <NovaDisciplina card={card} abas={abas.filter((a) => a !== 'Geral')} onClose={() => setNova(false)} onCriada={(id) => { setNova(false); onAbrir(id) }} />}
    </div>
  )
}

const slug = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

function EditarCurso({ card, existentes, onClose, onCriado }: { card: Card | null; existentes: string[]; onClose: () => void; onCriado?: (chave: string) => void }) {
  const qc = useQueryClient()
  const [nome, setNome] = useState(card?.nome ?? '')
  const [capa, setCapa] = useState<string | null>(card?.capa ?? null)
  const [ativo, setAtivo] = useState<'auto' | 'sim' | 'nao'>(!card ? 'sim' : card.ativoManual === null ? 'auto' : card.ativoManual ? 'sim' : 'nao')
  const [enviando, setEnviando] = useState(false)
  async function enviar(f: File | undefined) {
    if (!f) return
    if (f.size > 3 * 1024 * 1024) return showError('A imagem passa de 3 MB.')
    setEnviando(true)
    try {
      await supabase.auth.getSession()
      const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg'
      const caminho = `${card?.chave ?? (slug(nome) || 'curso')}-${Date.now()}.${ext}`
      const { error } = await supabase.storage.from('ava-capas').upload(caminho, f, { contentType: f.type, upsert: true })
      if (error) throw error
      setCapa(supabase.storage.from('ava-capas').getPublicUrl(caminho).data.publicUrl)
    } catch (e) { showError((e as Error).message || 'Não foi possível enviar a imagem.') } finally { setEnviando(false) }
  }
  const salvar = useMutation({
    mutationFn: async () => {
      const chave = card?.chave ?? slug(nome)
      if (!chave) throw new Error('Informe o nome do curso.')
      if (!card && existentes.includes(chave)) throw new Error('Já existe um curso com esse nome.')
      await gestaoCall('programa_salvar', { chave, nome: nome.trim(), capa_url: capa ?? '', ativo: ativo === 'auto' ? null : ativo === 'sim' })
      return chave
    },
    onSuccess: (chave) => { showSuccess(card ? 'Curso salvo.' : 'Curso criado.'); qc.invalidateQueries({ queryKey: ['ava-gestao-cursos'] }); if (card) onClose(); else onCriado?.(chave) }, onError: (e) => showError((e as Error).message),
  })
  return (
    <Modal titulo={card ? 'Editar curso' : 'Novo curso'} onClose={onClose}>
      <Rot>Nome do curso</Rot><Inp value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} />
      <Rot>Capa (imagem 16:9, até 3 MB)</Rot>
      <div className="flex items-center gap-3">
        <div className="h-16 w-28 rounded-lg bg-[var(--bg-card-hover)]" style={capa ? { background: `center / cover no-repeat url(${capa})` } : undefined} />
        <label className="btn-pill px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer">{enviando ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Enviar imagem
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => enviar(e.target.files?.[0])} /></label>
        {capa && <button type="button" className="text-xs text-[var(--text-muted)] underline" onClick={() => setCapa(null)}>Remover</button>}
      </div>
      <Rot>Situação</Rot>
      <select value={ativo} onChange={(e) => setAtivo(e.target.value as typeof ativo)} className={CAMPO}>
        <option value="auto">Automática (ativo se tem disciplina nos 2 semestres mais recentes)</option>
        <option value="sim">Ativo</option><option value="nao">Inativo</option>
      </select>
      <div className="mt-5 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn disabled={salvar.isPending || enviando || !nome.trim()} onClick={() => salvar.mutate()}>{card ? 'Salvar' : 'Criar curso'}</Btn></div>
    </Modal>
  )
}

function NovaDisciplina({ card, abas, onClose, onCriada }: { card: Card; abas: string[]; onClose: () => void; onCriada: (id: number) => void }) {
  const qc = useQueryClient()
  const [titulo, setTitulo] = useState('')
  const [periodo, setPeriodo] = useState(abas[0] ?? '')
  const [semestre, setSemestre] = useState(card.turma ?? '')
  const criar = useMutation({
    mutationFn: () => gestaoCall<{ id: number }>('curso_criar', { programa_chave: card.chave, curso_nome: card.nome, titulo: titulo.trim(), periodo: periodo.trim(), semestre: semestre.trim() }),
    onSuccess: (r) => { showSuccess('Disciplina criada como rascunho.'); qc.invalidateQueries({ queryKey: ['ava-gestao-cursos'] }); onCriada(r.id) }, onError: (e) => showError((e as Error).message),
  })
  return (
    <Modal titulo={`Nova disciplina em ${card.nome}`} onClose={onClose}>
      <Rot>Título da disciplina</Rot><Inp value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} autoFocus />
      <Rot>Período (P1, P2, T1, Modular…)</Rot>
      <Inp value={periodo} onChange={(e) => setPeriodo(e.target.value)} maxLength={30} list="ava-periodos" placeholder="Ex.: P1" />
      <datalist id="ava-periodos">{abas.map((a) => <option key={a} value={a} />)}</datalist>
      <Rot>Semestre (AAAA.S)</Rot><Inp value={semestre} onChange={(e) => setSemestre(e.target.value)} maxLength={6} placeholder="Ex.: 2027.1" />
      <p className="mt-3 text-xs text-[var(--text-muted)]">A disciplina nasce como rascunho. Depois de criar, você adiciona módulos e aulas no editor.</p>
      <div className="mt-5 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn disabled={criar.isPending || titulo.trim().length < 2} onClick={() => criar.mutate()}>Criar disciplina</Btn></div>
    </Modal>
  )
}
