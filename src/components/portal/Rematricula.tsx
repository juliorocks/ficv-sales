import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, GraduationCap, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withTimeout } from '../../utils/withTimeout'

type Cfg = { ativa: boolean; semestre: string; link: string; popup_desde: string; liberar_em: string | null; somente_teste: boolean; teste_ras: string[]; teste_estado: Estado | null }
type Mat = { curso: string | null; turma: string | null; situacao: string | null }
type Parc = { vencimento: string | null; situacao: string | null; data_pagamento: string | null }
export type Estado = 'liberada' | 'inadimplente'

const VIGENTE = /vigente|ativ|cursando/i
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const paga = (p: Parc) => /quit|pag|baix/i.test(p.situacao ?? '') || !!p.data_pagamento

export function useRematriculaConfig() {
  return useQuery<Cfg | null>({
    queryKey: ['portal-rematricula-cfg'], staleTime: 10 * 60_000, retry: 0,
    queryFn: async () => {
      const { data } = await withTimeout(supabase.from('portal_rematricula').select('ativa,semestre,link,popup_desde,liberar_em,somente_teste,teste_ras,teste_estado').eq('id', 1).maybeSingle(), 15000, 'rematricula')
      return (data as Cfg | null) ?? null
    },
  })
}

/** Só graduação com matrícula vigente e sem matrícula já feita no semestre da rematrícula. Adimplente = nenhuma parcela vencida em aberto. */
export function estadoRematricula(cfg: Cfg | null | undefined, matriculas: Mat[], parcelas: Parc[], aluno?: { ra?: string | null; rematricula_pendencias?: number }): Estado | null {
  if (!cfg?.ativa) return null
  const teste = !!aluno?.ra && (cfg.teste_ras ?? []).includes(aluno.ra)
  if (cfg.somente_teste && !teste) return null
  if (!teste && cfg.liberar_em && Date.now() < new Date(cfg.liberar_em).getTime()) return null
  const grad = matriculas.filter((m) => !/p[óo]s/i.test(`${m.curso ?? ''} ${m.turma ?? ''}`))
  if (!grad.some((m) => VIGENTE.test(m.situacao ?? ''))) return null
  const jaFez = grad.some((m) => (m.turma ?? '').includes(cfg.semestre) && !/cancel|rescind|encerr/i.test(m.situacao ?? ''))
  if (jaFez && !teste) return null
  if (teste && cfg.teste_estado) return cfg.teste_estado
  if (aluno?.rematricula_pendencias != null) return aluno.rematricula_pendencias > 0 ? 'inadimplente' : 'liberada'
  const t = hoje()
  return parcelas.some((p) => !paga(p) && p.vencimento && p.vencimento < t) ? 'inadimplente' : 'liberada'
}

export function RematriculaCard({ estado, cfg, onFinanceiro, onChamado }: { estado: Estado; cfg: Cfg; onFinanceiro: () => void; onChamado: () => void }) {
  const ok = estado === 'liberada'
  return (
    <div className={`rounded-xl border p-4 flex items-start gap-3 ${ok ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-red-500/40 bg-red-500/10'}`}>
      {ok ? <GraduationCap className="w-5 h-5 shrink-0 text-emerald-500 mt-0.5" /> : <AlertCircle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[var(--text-main)]">Rematrícula {cfg.semestre}</p>
        <Texto estado={estado} cfg={cfg} />
        <Acoes estado={estado} cfg={cfg} onFinanceiro={onFinanceiro} onChamado={onChamado} />
      </div>
    </div>
  )
}

function Texto({ estado, cfg }: { estado: Estado; cfg: Cfg }) {
  return (
    <>
      <p className="text-sm text-[var(--text-main)] mt-1">
        {estado === 'liberada'
          ? `Sua rematrícula para ${cfg.semestre} está liberada. Faça agora para garantir a sua vaga.`
          : 'Você tem pendências financeiras, por isso a rematrícula ainda não está liberada. Regularize no Financeiro. Em caso de dúvida, abra um atendimento com a Secretaria.'}
      </p>
      {estado === 'liberada' && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs font-medium text-[var(--text-main)]">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-px" />
          <span><b>Atenção:</b> a página de rematrícula é pessoal e intransferível. Não compartilhe o link nem acesse em nome de outra pessoa.</span>
        </p>
      )}
    </>
  )
}

function Acoes({ estado, cfg, onFinanceiro, onChamado, depois }: { estado: Estado; cfg: Cfg; onFinanceiro: () => void; onChamado: () => void; depois?: () => void }) {
  const b = 'text-xs font-semibold rounded-lg px-3 py-2'
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {estado === 'liberada'
        ? <a href={cfg.link} target="_blank" rel="noopener noreferrer" className={`${b} bg-emerald-600 text-white hover:bg-emerald-700`}>Fazer minha rematrícula →</a>
        : <>
            <button onClick={() => { depois?.(); onFinanceiro() }} className={`${b} bg-red-600 text-white hover:bg-red-700`}>Ver meu Financeiro →</button>
            <button onClick={() => { depois?.(); onChamado() }} className={`${b} border border-[var(--border)] text-[var(--text-main)]`}>Abrir atendimento na Secretaria</button>
          </>}
      {depois && <button onClick={depois} className={`${b} text-[var(--text-muted)]`}>Agora não</button>}
    </div>
  )
}

let abriuNestaPagina = false

/** Popup ao entrar no Portal: reaparece a cada carregamento até a rematrícula constar. */
export function RematriculaPopup({ estado, cfg, onFinanceiro, onChamado }: { estado: Estado | null; cfg: Cfg | null | undefined; onFinanceiro: () => void; onChamado: () => void }) {
  const [aberto, setAberto] = useState(() => !abriuNestaPagina)
  if (!estado || !cfg || !aberto) return null
  const fechar = () => { abriuNestaPagina = true; setAberto(false) }
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={fechar}>
      <div className="relative w-full max-w-md rounded-2xl bg-[var(--bg-card)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button aria-label="Fechar" onClick={fechar} className="absolute right-3 top-3 text-[var(--text-muted)]"><X className="w-5 h-5" /></button>
        <div className={`w-12 h-12 rounded-full flex items-center justify-center ${estado === 'liberada' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-red-500/15 text-red-400'}`}>
          {estado === 'liberada' ? <GraduationCap className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
        </div>
        <h2 className="text-lg font-bold text-[var(--text-main)] mt-3">Rematrícula {cfg.semestre}</h2>
        <Texto estado={estado} cfg={cfg} />
        <Acoes estado={estado} cfg={cfg} onFinanceiro={onFinanceiro} onChamado={onChamado} depois={fechar} />
      </div>
    </div>,
    document.body,
  )
}
