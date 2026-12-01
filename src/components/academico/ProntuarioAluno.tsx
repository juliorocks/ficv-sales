/**
 * Prontuário do aluno (menu "Prontuário", secretaria/coordenação/agente/admin): a vida inteira do aluno numa tela só,
 * lida do NOSSO banco (cadastro e histórico espelhados do Sponte, mais Portal, chamados, atendimento e CPA).
 * Dados pelas RPCs aluno_buscar e aluno_prontuario (SECURITY DEFINER, checam o papel).
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Search, User } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { useDebounce } from '@/hooks/use-debounce'
import { CAMPO, Inp } from '../cpa/cpaUi'

type Achado = { aluno_id: number; nome: string; cpf: string | null; ra: string | null; situacao: string | null; curso: string | null }
const ABAS = [['resumo', 'Resumo'], ['notas', 'Notas e histórico'], ['moodle', 'Moodle (EAD)'], ['ava', 'AVA'], ['financeiro', 'Financeiro'], ['atendimento', 'Atendimento']] as const

const brData = (s?: string | null) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString('pt-BR') : '—')
const brMoeda = (v?: number | null) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const mascaraCpf = (c?: string | null) => { const d = (c ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (c ?? '—') }

function Campo({ rotulo, valor }: { rotulo: string; valor?: string | number | null }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{rotulo}</p>
      <p className="text-sm text-[var(--text-main)] break-words">{valor === null || valor === undefined || valor === '' ? '—' : valor}</p>
    </div>
  )
}
const Bloco = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <div className="glass-card p-5 space-y-3">
    <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{titulo}</p>
    {children}
  </div>
)
const Vazio = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-[var(--text-muted)]">{children}</p>

export function ProntuarioAluno() {
  const [q, setQ] = useState('')
  const [alunoId, setAlunoId] = useState<number | null>(null)
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>('resumo')
  const qd = useDebounce(q, 350)

  const busca = useQuery({
    queryKey: ['prontuario-busca', qd],
    enabled: qd.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_buscar', { p_q: qd }), 15000, 'Busca')
      if (error) throw error
      return (data ?? []) as Achado[]
    },
  })
  const ficha = useQuery({
    queryKey: ['prontuario', alunoId],
    enabled: alunoId != null,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('aluno_prontuario', { p_aluno_id: alunoId }), 20000, 'Prontuário')
      if (error) throw error
      return data as any
    },
  })
  const d = ficha.data
  const c = d?.cadastro
  const nome = c?.nome ?? d?.matriculas?.[0]?.aluno ?? ''

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-[var(--text-main)]">Prontuário do aluno</h2>
        <p className="text-sm text-[var(--text-muted)]">Tudo do aluno em um lugar: cadastro, matrículas, notas, financeiro e atendimento.</p>
      </div>

      <div className="relative max-w-xl">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
        <Inp className="pl-9" placeholder="Nome, CPF, RA ou código do aluno" value={q} onChange={(e) => setQ(e.target.value)} />
        {qd.trim().length >= 2 && (busca.isFetching || busca.data) && (
          <div className="absolute z-20 mt-1 w-full glass-card max-h-80 overflow-auto p-1">
            {busca.isFetching && <p className="p-3 text-sm text-[var(--text-muted)]">Buscando…</p>}
            {!busca.isFetching && busca.error && <p className="p-3 text-sm text-red-500">Não foi possível buscar.</p>}
            {!busca.isFetching && busca.data?.length === 0 && <p className="p-3 text-sm text-[var(--text-muted)]">Nenhum aluno encontrado.</p>}
            {busca.data?.map((a) => (
              <button key={a.aluno_id} type="button" onClick={() => { setAlunoId(a.aluno_id); setAba('resumo'); setQ(''); }}
                className="w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-card-hover)]">
                <p className="text-sm font-medium text-[var(--text-main)]">{a.nome}</p>
                <p className="text-xs text-[var(--text-muted)]">{[a.curso, a.situacao, a.ra && `RA ${a.ra}`, a.cpf && mascaraCpf(a.cpf)].filter(Boolean).join(' · ')}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {alunoId == null && <div className="glass-card p-8 text-center"><User className="mx-auto mb-2 h-8 w-8 text-[var(--text-muted)]" /><Vazio>Busque um aluno para abrir o prontuário.</Vazio></div>}
      {alunoId != null && ficha.isLoading && <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</div>}
      {alunoId != null && ficha.error && <p className="text-sm text-red-500">Não foi possível abrir o prontuário.</p>}

      {d && (
        <>
          <div className="glass-card p-5 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="text-lg font-semibold text-[var(--text-main)]">{nome}</p>
            <p className="text-sm text-[var(--text-muted)]">{[c?.ra && `RA ${c.ra}`, c?.cpf && mascaraCpf(c.cpf), `Código ${alunoId}`].filter(Boolean).join(' · ')}</p>
            {!c && <p className="text-xs text-amber-500">Cadastro completo ainda não carregado do Sponte.</p>}
          </div>

          <div className="flex gap-2 border-b border-[var(--border)]">
            {ABAS.map(([k, n]) => (
              <button key={k} type="button" onClick={() => setAba(k)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${aba === k ? 'border-primary text-primary' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>{n}</button>
            ))}
          </div>

          {aba === 'resumo' && <Resumo d={d} />}
          {aba === 'notas' && <Notas h={d.historico} />}
          {aba === 'moodle' && <Moodle m={d.moodle} />}
          {aba === 'ava' && <Ava a={d.ava} />}
          {aba === 'financeiro' && <Financeiro p={d.parcelas} />}
          {aba === 'atendimento' && <Atendimento d={d} />}
        </>
      )}
    </div>
  )
}

function Resumo({ d }: { d: any }) {
  const c = d.cadastro
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bloco titulo="Dados pessoais">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Nascimento" valor={brData(c?.data_nascimento)} /><Campo rotulo="Sexo" valor={c?.sexo} />
          <Campo rotulo="CPF" valor={c?.cpf ? mascaraCpf(c.cpf) : null} /><Campo rotulo="RG" valor={c?.rg} />
          <Campo rotulo="Cidade natal" valor={c?.cidade_natal} /><Campo rotulo="Cadastro no Sponte" valor={brData(c?.data_cadastro)} />
        </div>
      </Bloco>
      <Bloco titulo="Contato e endereço">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Celular" valor={c?.celular} /><Campo rotulo="Telefone" valor={c?.telefone} />
          <div className="col-span-2"><Campo rotulo="E-mail" valor={c?.email} /></div>
          <div className="col-span-2"><Campo rotulo="Endereço" valor={[c?.endereco, c?.numero_endereco, c?.bairro, c?.cidade, c?.cep].filter(Boolean).join(', ')} /></div>
        </div>
      </Bloco>
      <Bloco titulo="Portal do Aluno">
        {d.portal ? (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Último acesso" valor={brData(d.portal.ultimo_acesso)} /><Campo rotulo="App instalado" valor={d.portal.app_instalado_em ? brData(d.portal.app_instalado_em) : 'Não'} />
            <Campo rotulo="E-mail da conta" valor={d.portal.email} /><Campo rotulo="Nível" valor={d.portal.nivel} />
          </div>
        ) : <Vazio>Ainda não tem conta no Portal.</Vazio>}
      </Bloco>
      {c?.observacao && <Bloco titulo="Observação do cadastro"><p className="text-sm whitespace-pre-wrap text-[var(--text-main)]">{c.observacao}</p></Bloco>}
      <div className="lg:col-span-2">
        <Bloco titulo={`Matrículas (${d.matriculas.length})`}>
          {d.matriculas.length === 0 ? <Vazio>Nenhuma matrícula.</Vazio> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Curso</th><th className="pr-3">Turma</th><th className="pr-3">Situação</th><th className="pr-3">Matrícula</th><th>Contrato</th></tr></thead>
                <tbody>
                  {d.matriculas.map((m: any) => (
                    <tr key={m.id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                      <td className="py-1.5 pr-3">{m.nome_curso}</td><td className="pr-3">{m.nome_turma}</td><td className="pr-3">{m.situacao}</td>
                      <td className="pr-3">{brData(m.data_matricula)}</td><td>{m.numero_contrato ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
      </div>
    </div>
  )
}

function Notas({ h }: { h: any[] }) {
  if (!h.length) return <Bloco titulo="Histórico"><Vazio>Nenhuma disciplina carregada para este aluno ainda.</Vazio></Bloco>
  const porTurma = new Map<string, any[]>()
  h.forEach((x) => porTurma.set(x.nome_turma ?? 'Sem turma', [...(porTurma.get(x.nome_turma ?? 'Sem turma') ?? []), x]))
  return (
    <div className="space-y-4">
      {[...porTurma.entries()].map(([turma, ds]) => (
        <Bloco key={turma} titulo={turma}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Disciplina</th><th className="pr-3">Notas</th><th className="pr-3">Média</th><th className="pr-3">Exame</th><th className="pr-3">Faltas</th><th>Situação</th></tr></thead>
              <tbody>
                {ds.map((x) => (
                  <tr key={x.disciplina_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                    <td className="py-1.5 pr-3">{x.disciplina}</td>
                    <td className="pr-3">{[x.nota1, x.nota2, x.nota3, x.nota4].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="pr-3">{x.media ?? '—'}</td><td className="pr-3">{x.exame_final ?? '—'}</td><td className="pr-3">{x.faltas ?? '—'}</td><td>{x.situacao ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Bloco>
      ))}
      <p className="text-xs text-[var(--text-muted)]">Notas como consolidadas no Sponte (as do EAD detalhadas ficam no Moodle).</p>
    </div>
  )
}

function Financeiro({ p }: { p: any[] }) {
  if (!p.length) return <Bloco titulo="Parcelas"><Vazio>Sem parcelas.</Vazio></Bloco>
  const hoje = new Date().toISOString().slice(0, 10)
  const atraso = p.filter((x) => x.situacao === 'Pendente' && x.vencimento < hoje)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="glass-card p-4"><Campo rotulo="Parcelas" valor={p.length} /></div>
        <div className="glass-card p-4"><Campo rotulo="Em atraso" valor={atraso.length} /></div>
        <div className="glass-card p-4"><Campo rotulo="Pago" valor={brMoeda(p.reduce((s, x) => s + (x.pago ?? 0), 0))} /></div>
      </div>
      <Bloco titulo="Parcelas">
        <div className="overflow-x-auto max-h-[28rem]">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Vencimento</th><th className="pr-3">Categoria</th><th className="pr-3">Valor</th><th className="pr-3">Pago</th><th className="pr-3">Pagamento</th><th>Situação</th></tr></thead>
            <tbody>
              {p.map((x, i) => (
                <tr key={i} className="border-t border-[var(--border)] text-[var(--text-main)]">
                  <td className="py-1.5 pr-3">{brData(x.vencimento)}</td><td className="pr-3">{x.categoria ?? '—'}</td><td className="pr-3">{brMoeda(x.valor)}</td>
                  <td className="pr-3">{x.pago ? brMoeda(x.pago) : '—'}</td><td className="pr-3">{brData(x.pagamento)}</td>
                  <td className={x.situacao === 'Pendente' && x.vencimento < hoje ? 'text-red-500' : ''}>{x.situacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloco>
    </div>
  )
}

function Atendimento({ d }: { d: any }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bloco titulo={`Chamados (${d.chamados.length})`}>
        {d.chamados.length === 0 ? <Vazio>Nenhum chamado.</Vazio> : d.chamados.map((t: any) => (
          <div key={t.id} className="border-t border-[var(--border)] pt-2 first:border-0 first:pt-0">
            <p className="text-sm text-[var(--text-main)]">{t.protocolo} · {t.titulo}</p>
            <p className="text-xs text-[var(--text-muted)]">{t.categoria} · {t.status} · {brData(t.criado)}</p>
          </div>
        ))}
      </Bloco>
      <Bloco titulo={`Comercial (${d.leads.length})`}>
        {d.leads.length === 0 ? <Vazio>Sem lead ligado a este aluno.</Vazio> : d.leads.map((l: any) => (
          <p key={l.id} className="text-sm text-[var(--text-main)]">{l.nome} · {l.etapa ?? '—'} · {brData(l.criado)}</p>
        ))}
      </Bloco>
      <Bloco titulo={`Avaliações CPA respondidas (${d.avaliacoes_cpa.length})`}>
        {d.avaliacoes_cpa.length === 0 ? <Vazio>Nenhuma.</Vazio> : d.avaliacoes_cpa.map((a: any, i: number) => (
          <p key={i} className="text-sm text-[var(--text-main)]">{a.contexto || 'Avaliação geral'} · {brData(a.em)}</p>
        ))}
      </Bloco>
    </div>
  )
}

const brDataHora = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')

function Moodle({ m }: { m: any }) {
  if (!m) return <Bloco titulo="Moodle"><Vazio>Ainda não consultado no Moodle.</Vazio></Bloco>
  const u = m.usuario
  if (!u.encontrado) return <Bloco titulo="Moodle"><Vazio>Nenhum usuário do Moodle com o e-mail deste aluno.</Vazio></Bloco>
  const cursos: any[] = m.cursos ?? []
  return (
    <div className="space-y-4">
      <Bloco titulo="Acesso ao Moodle">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Campo rotulo="Primeiro acesso" valor={brDataHora(u.primeiro_acesso)} /><Campo rotulo="Último acesso" valor={brDataHora(u.ultimo_acesso)} />
          <Campo rotulo="Usuário" valor={u.usuario} /><Campo rotulo="Conta" valor={u.suspenso ? 'Suspensa' : 'Ativa'} />
        </div>
      </Bloco>
      <Bloco titulo={`Cursos (${cursos.length})`}>
        {cursos.length === 0 ? <Vazio>Sem inscrição em cursos.</Vazio> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Curso</th><th className="pr-3">Início</th><th className="pr-3">Progresso</th><th className="pr-3">Nota</th><th className="pr-3">Último acesso</th><th>Concluído</th></tr></thead>
              <tbody>
                {cursos.map((c) => (
                  <tr key={c.curso_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                    <td className="py-1.5 pr-3">{c.nome}</td><td className="pr-3">{brData(c.inicio)}</td>
                    <td className="pr-3">{c.progresso == null ? '—' : `${Math.round(c.progresso)}%`}</td><td className="pr-3">{c.nota_final ?? '—'}</td>
                    <td className="pr-3">{brData(c.ultimo_acesso)}</td><td>{c.concluido ? 'Sim' : 'Não'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
      <p className="text-xs text-[var(--text-muted)]">Progresso e nota final como o Moodle informa. Tentativas de prova e envios de tarefa não estão liberados no acesso atual.</p>
    </div>
  )
}

const hm = (seg: number) => (seg >= 3600 ? `${Math.floor(seg / 3600)}h${String(Math.floor((seg % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(seg / 60)} min`)

function Ava({ a }: { a: any }) {
  if (!a) return <Bloco titulo="AVA"><Vazio>Este aluno ainda não tem conta no Portal, então não há uso do AVA.</Vazio></Bloco>
  const cursos: any[] = a.cursos ?? []
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card p-4"><Campo rotulo="Acesso ao AVA" valor={a.liberado ? 'Liberado' : 'Pela inscrição no Moodle'} /></div>
        <div className="glass-card p-4"><Campo rotulo="Dúvidas feitas" valor={a.perguntas} /></div>
        <div className="glass-card p-4"><Campo rotulo="Anotações" valor={a.anotacoes} /></div>
        <div className="glass-card p-4"><Campo rotulo="Perguntas ao assistente" valor={a.assistente} /></div>
      </div>
      <Bloco titulo={`Disciplinas no AVA (${cursos.length})`}>
        {cursos.length === 0 ? <Vazio>O aluno ainda não abriu nenhuma aula.</Vazio> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="py-1 pr-3">Disciplina</th><th className="pr-3">Período</th><th className="pr-3">Vídeos concluídos</th><th className="pr-3">Assistido no AVA</th><th>Última atividade</th></tr></thead>
              <tbody>
                {cursos.map((c) => (
                  <tr key={c.curso_id} className="border-t border-[var(--border)] text-[var(--text-main)]">
                    <td className="py-1.5 pr-3">{c.titulo}</td><td className="pr-3">{[c.periodo, c.semestre].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="pr-3">{c.aulas ? `${c.concluidas}/${c.aulas} (${Math.round((c.concluidas / c.aulas) * 100)}%)` : '—'}</td>
                    <td className="pr-3">{c.assistidas_seg ? hm(c.assistidas_seg) : '—'}</td><td>{brData(c.ultimo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
      <p className="text-xs text-[var(--text-muted)]">Vídeos concluídos incluem os importados do histórico do Moodle; "assistido no AVA" conta só o que o aluno viu aqui.</p>
    </div>
  )
}
