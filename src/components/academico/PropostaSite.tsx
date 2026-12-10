import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { withTimeout } from '@/utils/withTimeout'
import { showError, showSuccess } from '@/utils/toast'
import { Btn } from '../cpa/cpaUi'
import { Modal } from '../ava-admin/ui'

export type Mudanca = { campo: string; rotulo: string; atual: string; novo: string; valor: string | number }
export type PropostaSite = { siteId: string; paginaNome: string; mudancas: Mudanca[] }
type ParteP = { n_parcelas: string; valor: string }
export type PlanoP = { ativo: boolean; padrao: boolean; mensalidade: ParteP; matricula: ParteP }

export const chaveCurso = (nome: string) => nome.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase()
const num = (s: string) => { const n = Number(String(s ?? '').replace(',', '.')); return s && Number.isFinite(n) && n > 0 ? n : null }
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/**
 * Depois de salvar um curso do Acadêmico: se ele é o cadastro mais recente do grupo e há página no site ligada a esse curso
 * (site_cursos.programa_curso), devolve o que mudaria na página (coordenação, parcelas e valor da parcela). Sem site (produção) ou
 * sem diferença, devolve null.
 */
export async function propostaParaSite(pid: number, nome: string, coordenador: string, planos: PlanoP[]): Promise<PropostaSite | null> {
  try {
    const chave = chaveCurso(nome)
    const rec = await withTimeout(supabase.rpc('ac_programa_recente', { p_chave: chave }), 15000, 'Curso recente')
    if (rec.error || rec.data !== pid) return null
    const st = await withTimeout(supabase.from('site_cursos').select('id,nome,coordenacao,num_parcelas,valor_parcela').eq('programa_curso', chave), 15000, 'Site')
    if (st.error || !st.data?.length) return null
    const pl = planos.find(p => p.ativo && p.padrao) ?? planos.find(p => p.ativo) ?? planos[0]
    const nm = pl ? num(pl.mensalidade.n_parcelas) : null, vm = pl ? num(pl.mensalidade.valor) : null
    const nParc = nm ? nm + (pl && num(pl.matricula.valor) ? (num(pl.matricula.n_parcelas) ?? 1) : 0) : null
    const s: any = st.data[0], mud: Mudanca[] = []
    if (coordenador.trim() && coordenador.trim() !== (s.coordenacao ?? '')) mud.push({ campo: 'coordenacao', rotulo: 'Coordenação', atual: s.coordenacao || '—', novo: coordenador.trim(), valor: coordenador.trim() })
    if (nParc && nParc !== s.num_parcelas) mud.push({ campo: 'num_parcelas', rotulo: 'Parcelas', atual: s.num_parcelas ? `${s.num_parcelas}x` : '—', novo: `${nParc}x`, valor: nParc })
    if (vm && Math.abs(vm - Number(s.valor_parcela ?? 0)) > 0.004) mud.push({ campo: 'valor_parcela', rotulo: 'Valor da parcela', atual: s.valor_parcela ? brl(Number(s.valor_parcela)) : '—', novo: brl(vm), valor: vm })
    return mud.length ? { siteId: s.id, paginaNome: s.nome, mudancas: mud } : null
  } catch { return null }
}

/** Pergunta se a página do site deve acompanhar o que mudou no Acadêmico. */
export function PerguntaSite({ proposta, onFim }: { proposta: PropostaSite; onFim: () => void }) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set(proposta.mudancas.map(m => m.campo)))
  const [publicar, setPublicar] = useState(false)
  const [salvando, setSalvando] = useState(false)
  async function aplicar() {
    setSalvando(true)
    try {
      await supabase.auth.getSession()
      const patch = Object.fromEntries(proposta.mudancas.filter(m => marcados.has(m.campo)).map(m => [m.campo, m.valor]))
      if (Object.keys(patch).length) {
        const r = await withTimeout(supabase.from('site_cursos').update(patch).eq('id', proposta.siteId).select('id'), 15000, 'Atualizar site')
        if (r.error) throw r.error
        if (!r.data?.length) throw new Error('A página não foi atualizada (sem permissão: só admin altera o site).')
        if (publicar) { const p = await withTimeout(supabase.rpc('site_publicar'), 15000, 'Publicar'); if (p.error) throw p.error }
        showSuccess(publicar ? 'Página atualizada; o site está sendo publicado.' : 'Página do site atualizada (publique o site para aparecer).')
      }
      onFim()
    } catch (e) { showError((e as Error).message); setSalvando(false) }
  }
  return (
    <Modal titulo="Atualizar também no site?" onClose={onFim} largura="max-w-lg">
      <p className="mb-3 text-sm text-[var(--text-muted)]">Este curso está ligado à página <b className="text-[var(--text-main)]">{proposta.paginaNome}</b> do site. O que mudou:</p>
      <div className="space-y-2">
        {proposta.mudancas.map(m => (
          <label key={m.campo} className="flex items-start gap-2 rounded-xl bg-[var(--bg-card-hover)] p-3 text-sm">
            <input type="checkbox" className="mt-1" checked={marcados.has(m.campo)} onChange={e => setMarcados(x => { const n = new Set(x); e.target.checked ? n.add(m.campo) : n.delete(m.campo); return n })} />
            <span><b>{m.rotulo}</b><br /><span className="text-[var(--text-muted)]">{m.atual} → </span><b>{m.novo}</b></span>
          </label>))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={publicar} onChange={e => setPublicar(e.target.checked)} /> Publicar o site agora</label>
      <div className="mt-5 flex justify-end gap-2"><Btn variant="ghost" onClick={onFim}>Não alterar o site</Btn><Btn onClick={aplicar} disabled={salvando || marcados.size === 0}>{salvando ? 'Atualizando…' : 'Atualizar no site'}</Btn></div>
    </Modal>
  )
}
