/** Histórico escolar do Bacharelado em Direito, no modelo da secretaria. Monta a prévia a partir das notas do prontuário
 *  (Sponte + Moodle), sem optativas; a secretaria confere/edita e imprime (ou salva em PDF). */
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import { CAMPO } from '../cpa/cpaUi'
import { acharNaMatriz, ehOptativa } from '@/utils/historicoDireito'

export type LinhaOrigem = { chave: string; disciplina: string; media: string | null; situacao: string | null; moodle: boolean; calculada?: boolean }
export type ItemOrigem = { semestre: string | null; aba: string; linhas: LinhaOrigem[] }
type Linha = { id: string; incluir: boolean; periodo: string; semestre: number | null; disciplina: string; docente: string; ch: string; freq: string; media: string; sit: string; calculada: boolean }

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const SIT = (s: string | null): string | null => (/^aprovad/i.test(s ?? '') ? 'AP' : /^reprovad/i.test(s ?? '') ? 'RM' : /cursand/i.test(s ?? '') ? 'CURS' : /aproveit/i.test(s ?? '') ? 'AE' : null)
const brData = (d?: string | null) => { const m = (d ?? '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
const cpfMasc = (v?: string | null) => { const d = (v ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : (v ?? '') }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

function montarLinhas(itens: ItemOrigem[]): Linha[] {
  const porChave = new Map<string, Linha>()
  for (const it of itens) {
    const pn = it.aba.match(/^P(\d+)$/i)
    for (const l of it.linhas) {
      if (ehOptativa(l.disciplina)) continue
      const sit = SIT(l.situacao)
      if (!sit) continue
      const mat = acharNaMatriz(l.disciplina, pn ? Number(pn[1]) : null)
      const chave = mat ? mat.nome : sa(l.disciplina)
      const nova: Linha = {
        id: `${it.aba}|${l.chave}`, incluir: true, periodo: it.semestre ?? '', semestre: pn ? Number(pn[1]) : mat?.semestre ?? null,
        disciplina: (mat?.nome ?? l.disciplina).toUpperCase(), docente: mat?.docente ?? '', ch: mat ? String(mat.ch) : '',
        freq: sit === 'AP' || sit === 'RM' ? 'FS' : '', media: l.media ?? '', sit, calculada: !!l.calculada,
      }
      const antiga = porChave.get(chave)
      const melhor = !antiga || (antiga.sit !== 'AP' && sit === 'AP') || (antiga.calculada && !l.calculada && antiga.sit === sit)
      if (melhor) porChave.set(chave, nova)
    }
  }
  return [...porChave.values()].sort((a, b) => (a.semestre ?? 99) - (b.semestre ?? 99) || a.periodo.localeCompare(b.periodo) || a.disciplina.localeCompare(b.disciplina))
}

function html(d: { nome: string; nasc: string; nac: string; rg: string; mat: string; cpf: string; ano: string; realizado: string; forma: string; periodoCurso: string; ativ: string; total: string; cra: string; enade: string; conclusao: string; colacao: string; expedicao: string; mostrarMedia: boolean }, linhas: Linha[]) {
  const hoje = new Date()
  const rows = linhas.map((l) => `<tr><td class="c">${esc(l.periodo)}</td><td class="c sm">${l.semestre ? `${l.semestre}° Semestre` : ''}</td><td><b>${esc(l.disciplina)}</b>${l.docente ? `<div class="doc">${esc(l.docente)}</div>` : ''}</td><td class="c">${esc(l.ch)}</td><td class="c">${esc(l.freq)}</td><td class="c">${d.mostrarMedia ? esc(l.media) : ''}</td><td class="c">${esc(l.sit)}</td></tr>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Histórico acadêmico - ${esc(d.nome)}</title><style>
@page{size:A4;margin:14mm 12mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#000;margin:0}
.t{text-align:center}.t h1{font-size:15px;margin:6px 0 2px}.t p{margin:1px 0;font-size:10px}.h2{text-align:center;font-weight:700;text-decoration:underline;font-size:13px;margin:12px 0 10px}
table{width:100%;border-collapse:collapse;margin-bottom:10px}td,th{border:1px solid #000;padding:2px 5px;vertical-align:middle}th{background:#fff}.sec{font-weight:700}.c{text-align:center}.sm{font-size:9px}.doc{font-size:9.5px;margin-top:2px}
tr{page-break-inside:avoid}.cab img{height:62px}.nb td{border:none}
</style></head><body>
<div class="cab"><img src="${location.origin}/email/logo-ficv.png" alt="FICV"></div>
<div class="t"><h1>FACULDADE INTERNACIONAL CIDADE VIVA</h1><p>Rua Luzia Simões Bertolini, nº 100, Aeroclube, João Pessoa/PB, Brasil - CEP: 58036-630</p><p>(83) 3041-7471</p><p>Credenciada pela Portaria MEC nº 35 de 18 de janeiro de 2018, D.O.U. nº 14, Seção 1, pág. 16, publicado em 19/01/2018.</p></div>
<div class="h2">HISTÓRICO ACADÊMICO</div>
<table><tr><td class="sec" colspan="3">IDENTIFICAÇÃO</td></tr><tr><td colspan="3">Nome do aluno: ${esc(d.nome)}</td></tr><tr><td>Data de nascimento: ${esc(d.nasc)}</td><td colspan="2">Nacionalidade: ${esc(d.nac)}</td></tr><tr><td>R.G: ${esc(d.rg)}</td><td>Nº matrícula: ${esc(d.mat)}</td><td>CPF: ${esc(d.cpf)}</td></tr></table>
<table><tr><td class="sec" colspan="2">PROCESSO SELETIVO</td></tr><tr><td>Ano/Semestre: ${esc(d.ano)}</td><td>Realizado em: ${esc(d.realizado)}</td></tr><tr><td colspan="2">Forma de Ingresso: ${esc(d.forma)}</td></tr></table>
<table><tr><td class="sec" colspan="2">CURSO</td></tr><tr><td>Curso: Bacharelado em Direito</td><td>Período de realização do curso: ${esc(d.periodoCurso)}</td></tr></table>
<table><tr><td class="sec" colspan="7">DISCIPLINAS</td></tr><tr><th style="width:9%">Período</th><th style="width:11%">Semestre</th><th>Disciplina</th><th style="width:6%">C.H.</th><th style="width:6%">Freq.</th><th style="width:7%">Média</th><th style="width:6%">Sit.</th></tr>${rows}
<tr><td colspan="4" class="c"><b>Atividades Complementares:</b></td><td colspan="3" class="c">${esc(d.ativ)}</td></tr><tr><td colspan="4" class="c"><b>Total de Horas-Aula:</b></td><td colspan="3" class="c">${esc(d.total)}</td></tr><tr><td colspan="4" class="c"><b>Coeficiente de Rendimento (C.R.A):</b></td><td colspan="3" class="c">${esc(d.cra)}</td></tr></table>
<table><tr><td class="sec" colspan="5">LEGENDA</td></tr><tr><td><b>RF</b> - Reprovado(a) por falta</td><td><b>RM</b> - Reprovado(a) por média</td><td><b>MAT</b> - Matriculado(a)</td><td><b>DNC</b> - Disciplina não cursada</td><td><b>CURS</b> - Cursando</td></tr><tr><td><b>FS</b> - Frequência Suficiente</td><td><b>FI</b> - Frequência Insuficiente</td><td><b>AP</b> - Aprovado(a)</td><td><b>AE</b> - Aproveitamento de Estudos</td><td><b>TRANC</b> - Trancado</td></tr>
<tr><td class="sec" colspan="5">OBSERVAÇÕES</td></tr><tr><td colspan="5"><b>Situação ENADE:</b> ${esc(d.enade)}</td></tr><tr><td colspan="5"><b>Data de Conclusão do curso:</b> ${esc(d.conclusao)}</td></tr><tr><td colspan="5"><b>Data de Colação de Grau:</b> ${esc(d.colacao)}</td></tr><tr><td colspan="5"><b>Data de Expedição do Diploma:</b> ${esc(d.expedicao)}</td></tr></table>
<p class="t" style="margin-top:18px">JOÃO PESSOA/PB, ${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}</p>
<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`
}

export function HistoricoEscolar({ c, matriculas, itens, onFechar }: { c: any; matriculas: any[]; itens: ItemOrigem[]; onFechar: () => void }) {
  const [linhas, setLinhas] = useState<Linha[]>(() => montarLinhas(itens))
  const dir = matriculas.filter((m) => /direito/i.test(`${m.curso ?? ''} ${m.nome_turma ?? ''}`)).map((m) => m.data_matricula).filter(Boolean).sort()
  const ing = dir[0] ? new Date(dir[0]) : null
  const [f, setF] = useState({
    nome: c?.nome ?? '', nasc: brData(c?.data_nascimento), nac: 'Brasileiro(a)', rg: c?.rg ?? '', mat: c?.ra ?? '', cpf: cpfMasc(c?.cpf),
    ano: ing ? `${ing.getFullYear()}.${ing.getMonth() < 6 ? 1 : 2}` : '', realizado: '', forma: 'Seleção Simplificada', periodoCurso: '',
    ativ: '200', cra: '', enade: 'Dispensado(a)', conclusao: '', colacao: '', expedicao: '', totalManual: '', mostrarMedia: false,
  })
  const incl = linhas.filter((l) => l.incluir)
  const totalAuto = useMemo(() => String(incl.reduce((s, l) => s + (Number(l.ch) || 0), 0) + (Number(f.ativ) || 0)), [incl, f.ativ])
  const total = f.totalManual || totalAuto
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  const edit = (id: string, k: keyof Linha, v: string | boolean) => setLinhas((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)))
  function imprimir() {
    const w = window.open('', '_blank')
    if (!w) return
    w.document.open(); w.document.write(html({ ...f, total }, incl)); w.document.close()
  }
  const Inp = ({ k, rot, cls = '' }: { k: keyof typeof f; rot: string; cls?: string }) => (
    <label className={`block text-xs text-[var(--text-muted)] ${cls}`}>{rot}<input className={`${CAMPO} mt-0.5`} value={String(f[k])} onChange={(e) => set(k, e.target.value)} /></label>
  )
  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-5xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">Histórico escolar · Bacharelado em Direito</h3>
          <p className="text-xs text-[var(--text-muted)]">Montado das notas do prontuário, sem optativas. Confira e ajuste o que precisar antes de imprimir; nada aqui altera o cadastro do aluno.</p>
        </div>
        <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
          <Inp k="nome" rot="Nome do aluno" cls="sm:col-span-2" /><Inp k="nasc" rot="Data de nascimento" /><Inp k="nac" rot="Nacionalidade" />
          <Inp k="rg" rot="R.G" /><Inp k="mat" rot="Nº matrícula" /><Inp k="cpf" rot="CPF" /><Inp k="ano" rot="Processo seletivo: ano/semestre" />
          <Inp k="realizado" rot="Realizado em" /><Inp k="forma" rot="Forma de ingresso" /><Inp k="periodoCurso" rot="Período de realização do curso" cls="sm:col-span-2" />
        </div>
        <div className="glass-card overflow-x-auto p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-[var(--text-main)]">Disciplinas ({incl.length} de {linhas.length})</p>
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]"><input type="checkbox" checked={f.mostrarMedia} onChange={(e) => set('mostrarMedia', e.target.checked)} />Mostrar a média (o modelo de Direito deixa em branco)</label>
          </div>
          {linhas.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nenhuma disciplina de Direito com situação (aprovado, reprovado ou cursando) para listar.</p>}
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]"><th className="w-8"></th><th className="pr-2">Período</th><th className="pr-2">Sem.</th><th className="pr-2">Disciplina / docente</th><th className="pr-2">C.H.</th><th className="pr-2">Média</th><th>Sit.</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className={`border-t border-[var(--border)] align-top ${l.incluir ? '' : 'opacity-40'}`}>
                  <td className="py-1.5"><input type="checkbox" checked={l.incluir} onChange={(e) => edit(l.id, 'incluir', e.target.checked)} /></td>
                  <td className="pr-2"><input className={`${CAMPO} !w-20`} value={l.periodo} onChange={(e) => edit(l.id, 'periodo', e.target.value)} /></td>
                  <td className="pr-2 pt-2 text-xs text-[var(--text-muted)]">{l.semestre ? `${l.semestre}°` : '—'}</td>
                  <td className="pr-2"><p className="text-[var(--text-main)]">{l.disciplina}{l.calculada && <span className="ml-1 text-[11px] text-[var(--text-muted)]">· situação calculada</span>}</p>
                    <input className={`${CAMPO} mt-1`} placeholder="Docente" value={l.docente} onChange={(e) => edit(l.id, 'docente', e.target.value)} /></td>
                  <td className="pr-2"><input className={`${CAMPO} !w-16`} value={l.ch} onChange={(e) => edit(l.id, 'ch', e.target.value)} /></td>
                  <td className="pr-2 pt-2 text-[var(--text-main)]">{l.media || '—'}</td>
                  <td className="pt-2 font-medium text-[var(--text-main)]">{l.sit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="glass-card grid gap-3 p-4 sm:grid-cols-4">
          <Inp k="ativ" rot="Atividades complementares (h)" />
          <label className="block text-xs text-[var(--text-muted)]">Total de horas-aula (soma automática: {totalAuto})<input className={`${CAMPO} mt-0.5`} value={f.totalManual} placeholder={totalAuto} onChange={(e) => set('totalManual', e.target.value)} /></label>
          <Inp k="cra" rot="C.R.A" /><Inp k="enade" rot="Situação ENADE" />
          <Inp k="conclusao" rot="Data de conclusão do curso" /><Inp k="colacao" rot="Data de colação de grau" /><Inp k="expedicao" rot="Data de expedição do diploma" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-main)]">Fechar</button>
          <button type="button" onClick={imprimir} disabled={!incl.length} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"><Printer className="h-4 w-4" />Imprimir / salvar PDF</button>
        </div>
      </div>
    </div>, document.body)
}
