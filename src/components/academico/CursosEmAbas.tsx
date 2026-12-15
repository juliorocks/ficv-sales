import React, { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ordemAba } from '@/utils/cursoNome'

/** Um bloco por curso, recolhido; dentro, abas dos períodos; clicar na aba abre os itens daquele período. Usado no prontuário e no Acadêmico. */
export type ItemAgr<T> = { dado: T; curso: string; semestre: string | null; aba: string }

/** Um bloco por curso; dentro, abas dos períodos; clicar na aba abre as disciplinas daquele período. */
export function CursosEmAbas<T>({ itens, renderAba, rodape, resumo, aberto, acaoCurso, cartoes, detalheAba }: { cartoes?: boolean; detalheAba?: (lista: ItemAgr<T>[]) => string; acaoCurso?: (lista: ItemAgr<T>[]) => React.ReactNode; itens: ItemAgr<T>[]; renderAba: (dados: T[], semestres: (string | null)[], aba: string) => React.ReactNode; rodape?: (curso: string) => React.ReactNode; resumo?: (lista: ItemAgr<T>[]) => string; aberto?: boolean }) {
  const cursos = new Map<string, ItemAgr<T>[]>()
  itens.forEach((i) => { const k = i.curso.toLowerCase(); cursos.set(k, [...(cursos.get(k) ?? []), i]) })
  return (
    <div className="space-y-4">
      {[...cursos.values()].map((lista) => <CursoBloco key={lista[0].curso.toLowerCase()} lista={lista} renderAba={renderAba} rodape={rodape} resumo={resumo} aberto={aberto} acaoCurso={acaoCurso} cartoes={cartoes} detalheAba={detalheAba} />)}
    </div>
  )
}

function CursoBloco<T>({ lista, renderAba, rodape, resumo, aberto: abertoInicial, acaoCurso, cartoes, detalheAba }: { cartoes?: boolean; detalheAba?: (lista: ItemAgr<T>[]) => string; acaoCurso?: (lista: ItemAgr<T>[]) => React.ReactNode; lista: ItemAgr<T>[]; renderAba: (dados: T[], semestres: (string | null)[], aba: string) => React.ReactNode; rodape?: (curso: string) => React.ReactNode; resumo?: (lista: ItemAgr<T>[]) => string; aberto?: boolean }) {
  const abas = [...new Set(lista.map((i) => i.aba))].sort((x, y) => ordemAba(x) - ordemAba(y) || x.localeCompare(y))
  const recente = [...lista].sort((x, y) => (y.semestre ?? '').localeCompare(x.semestre ?? ''))[0]?.aba
  const [aberto, setAberto] = useState(!!abertoInicial)
  const [aba, setAba] = useState<string>(recente && abas.includes(recente) ? recente : abas[0])
  const doAba = lista.filter((i) => i.aba === aba)
  return (
    <div className="glass-card p-5 space-y-3">
      <button type="button" onClick={() => setAberto((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{lista[0].curso}</span>
        <span className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          {resumo ? resumo(lista) : abas.length > 1 || abas[0] !== 'Geral' ? `${abas.length} ${abas.length === 1 ? 'período' : 'períodos'}` : `${lista.length} ${lista.length === 1 ? 'item' : 'itens'}`}
          <ChevronDown className={`h-4 w-4 transition-transform ${aberto ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {aberto && (
        <>
          {acaoCurso?.(lista)}
          {cartoes && (abas.length > 1 || abas[0] !== 'Geral') ? (
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Períodos</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                {abas.map((a) => {
                  const l = lista.filter((i) => i.aba === a)
                  return (
                    <button key={a} type="button" onClick={() => setAba(a)}
                      className={`rounded-xl border p-3 text-left transition ${aba === a ? 'border-primary bg-primary text-white shadow-sm' : 'border-[var(--border)] bg-[var(--bg-card-hover)] hover:border-primary/50'}`}>
                      <span className="block text-base font-semibold leading-tight">{a}</span>
                      <span className={`mt-1 block text-[11px] ${aba === a ? 'text-white/80' : 'text-[var(--text-muted)]'}`}>{detalheAba ? detalheAba(l) : `${l.length} ${l.length === 1 ? 'item' : 'itens'}`}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : abas.length > 1 || abas[0] !== 'Geral' ? (
            <div className="flex flex-wrap gap-1.5">
              {abas.map((a) => (
                <button key={a} type="button" onClick={() => setAba(a)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${aba === a ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>
                  {a} <span className="opacity-70">({lista.filter((i) => i.aba === a).length})</span>
                </button>
              ))}
            </div>
          ) : null}
          {renderAba(doAba.map((i) => i.dado), doAba.map((i) => i.semestre), aba)}
          {rodape?.(lista[0].curso)}
        </>
      )}
    </div>
  )
}

