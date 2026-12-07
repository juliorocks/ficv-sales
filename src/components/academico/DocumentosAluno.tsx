/**
 * "Emitir documento" na ficha do aluno (admin, secretaria, coordenador): certificado de matrícula e declarações de matrícula, falta e provas.
 * O texto vem preenchido com os dados do aluno e pode ser editado; ao emitir, o servidor registra código, hash e IP (documento-emitir)
 * e o PDF sai com QR de verificação (/verificar/<código>). Textos-modelo: a secretaria revisa antes de usar.
 */
import React, { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Printer, X } from 'lucide-react'
import { CAMPO } from '../cpa/cpaUi'
import { showError } from '@/utils/toast'
import { emitirDocumento, rodapeAutenticidade, type TipoDocumento } from '@/utils/documentoAutentico'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const extenso = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
const brData = (s?: string | null) => { const m = (s ?? '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
const cpfMasc = (v?: string | null) => { const d = (v ?? '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : (v ?? '') }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

type Tipo = Extract<TipoDocumento, 'declaracao_matricula' | 'certificado_matricula' | 'declaracao_falta' | 'declaracao_provas'>
const TIPOS: Record<Tipo, { nome: string; titulo: string }> = {
  declaracao_matricula: { nome: 'Declaração de matrícula', titulo: 'DECLARAÇÃO DE MATRÍCULA' },
  certificado_matricula: { nome: 'Certificado de matrícula', titulo: 'CERTIFICADO DE MATRÍCULA' },
  declaracao_falta: { nome: 'Declaração de falta', titulo: 'DECLARAÇÃO DE FALTA' },
  declaracao_provas: { nome: 'Declaração de provas', titulo: 'DECLARAÇÃO DE PROVAS' },
}

export function DocumentosAluno({ c, matriculas, onFechar }: { c: any; matriculas: any[]; onFechar: () => void }) {
  const vig = matriculas.find((m) => /vigente/i.test(m.situacao ?? '')) ?? matriculas[0] ?? null
  const semestre = (vig?.nome_turma ?? '').match(/\b(20\d{2}\.\d)\b/)?.[1] ?? ''
  const [tipo, setTipo] = useState<Tipo>('declaracao_matricula')
  const [curso, setCurso] = useState<string>(vig?.curso ?? '')
  const [datas, setDatas] = useState('')
  const [motivo, setMotivo] = useState('')
  const [disciplinas, setDisciplinas] = useState('')
  const [manual, setManual] = useState<string | null>(null)
  const [emitindo, setEmitindo] = useState(false)

  const ident = `o(a) aluno(a) ${c?.nome ?? ''}, matrícula nº ${c?.ra ?? '—'}${c?.data_nascimento ? `, nascido(a) em ${brData(c.data_nascimento)}` : ''}${c?.cpf ? `, portador(a) do CPF nº ${cpfMasc(c.cpf)}` : ''}`
  const auto = useMemo(() => {
    const sem = semestre ? `, no semestre letivo de ${semestre}` : ''
    if (tipo === 'declaracao_matricula') return `Declaramos para os devidos fins que ${ident}, encontra-se regularmente matriculado(a) no curso ${curso || '—'}, nesta Instituição de Ensino Superior${sem}.`
    if (tipo === 'certificado_matricula') return `Certificamos que ${ident}, está regularmente matriculado(a) no curso ${curso || '—'}, nesta Instituição de Ensino Superior${sem}.`
    if (tipo === 'declaracao_falta') return `Declaramos, para os devidos fins, que ${ident}, regularmente matriculado(a) no curso ${curso || '—'}, esteve ausente das atividades acadêmicas ${datas ? `no(s) dia(s) ${datas}` : 'na(s) data(s) indicada(s)'}${disciplinas ? `, referentes a ${disciplinas}` : ''}${motivo ? `, em razão de ${motivo}` : ''}.`
    return `Declaramos, para os devidos fins, que ${ident}, regularmente matriculado(a) no curso ${curso || '—'}, ${datas ? `realizou/realizará avaliações acadêmicas no(s) dia(s) ${datas}` : 'possui avaliações acadêmicas nas datas indicadas'}${disciplinas ? `, referentes a ${disciplinas}` : ''}${motivo ? `. ${motivo}` : ''}.`
  }, [tipo, curso, datas, motivo, disciplinas, ident, semestre])
  const corpo = manual ?? auto
  const precisaDatas = tipo === 'declaracao_falta' || tipo === 'declaracao_provas'

  async function emitir() {
    const w = window.open('', '_blank')
    if (!w) { showError('O navegador bloqueou a janela. Libere pop-ups para este site.'); return }
    w.document.write('<p style="font-family:sans-serif;padding:24px">Gerando o documento com código de autenticidade…</p>')
    try {
      const hoje = new Date()
      const conteudo = { titulo: TIPOS[tipo].titulo, corpo, local_data: `João Pessoa/PB, ${extenso(hoje)}.`, aluno: { nome: c?.nome ?? '', ra: c?.ra ?? '', cpf: cpfMasc(c?.cpf), nascimento: brData(c?.data_nascimento) }, curso, datas, disciplinas, motivo }
      const doc = await emitirDocumento({ tipo, alunoId: c?.aluno_id ?? null, alunoNome: c?.nome ?? '', curso, conteudo })
      const rodape = await rodapeAutenticidade(doc)
      w.document.open(); w.document.write(htmlDocumento(conteudo.titulo, corpo, conteudo.local_data, rodape)); w.document.close()
    } catch (e: any) { w.close(); showError(e?.message ?? 'Não foi possível gerar o documento.') }
  }

  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="relative w-full max-w-2xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-main,var(--bg-card))] p-4 shadow-2xl sm:p-5">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div>
          <h3 className="text-lg font-semibold text-[var(--text-main)]">Emitir documento · {c?.nome}</h3>
          <p className="text-xs text-[var(--text-muted)]">O texto abaixo é um modelo: revise e ajuste antes de emitir. Cada emissão recebe código, hash e IP, e o documento sai com QR de verificação.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-[var(--text-muted)]">Documento
            <select className={`${CAMPO} mt-0.5`} value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); setManual(null) }}>{(Object.keys(TIPOS) as Tipo[]).map((k) => <option key={k} value={k}>{TIPOS[k].nome}</option>)}</select>
          </label>
          <label className="block text-xs text-[var(--text-muted)]">Curso
            <input className={`${CAMPO} mt-0.5`} value={curso} onChange={(e) => setCurso(e.target.value)} list="docs-cursos" />
            <datalist id="docs-cursos">{[...new Set(matriculas.map((m) => m.curso).filter(Boolean))].map((x) => <option key={x} value={x} />)}</datalist>
          </label>
          {precisaDatas && <>
            <label className="block text-xs text-[var(--text-muted)]">Data(s) <input className={`${CAMPO} mt-0.5`} placeholder="ex.: 12/12/2026 e 13/12/2026" value={datas} onChange={(e) => setDatas(e.target.value)} /></label>
            <label className="block text-xs text-[var(--text-muted)]">Disciplina(s), se houver <input className={`${CAMPO} mt-0.5`} value={disciplinas} onChange={(e) => setDisciplinas(e.target.value)} /></label>
            <label className="block text-xs text-[var(--text-muted)] sm:col-span-2">{tipo === 'declaracao_falta' ? 'Motivo (opcional)' : 'Observação (opcional)'} <input className={`${CAMPO} mt-0.5`} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          </>}
        </div>
        <label className="block text-xs text-[var(--text-muted)]">Texto do documento
          <textarea className={`${CAMPO} mt-0.5 min-h-[9rem]`} value={corpo} onChange={(e) => setManual(e.target.value)} />
        </label>
        {manual != null && <button type="button" onClick={() => setManual(null)} className="text-xs text-[var(--text-muted)] underline">Refazer o texto pelos campos</button>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-main)]">Fechar</button>
          <button type="button" onClick={async () => { setEmitindo(true); await emitir(); setEmitindo(false) }} disabled={emitindo || !corpo.trim()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {emitindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}Emitir e imprimir / salvar PDF
          </button>
        </div>
      </div>
    </div>, document.body)
}

function htmlDocumento(titulo: string, corpo: string, localData: string, rodape: string) {
  const o = window.location.origin
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page{size:A4;margin:16mm 16mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;font-size:13px}
.c{text-align:center}.b{font-weight:700}.logo{height:78px;display:block;margin:0 auto 18px}.cab p{margin:2px 0;font-size:12.5px}
h1{font-size:16px;text-align:center;margin:34px 0 34px}.corpo{text-align:center;font-weight:700;line-height:1.7;margin:0 8px 40px;font-size:13.5px}
.ass{display:block;margin:34px auto 0;width:420px;max-width:100%}.end{text-align:center;font-size:11px;margin-top:26px;line-height:1.5}
</style></head><body>
<img class="logo" src="${o}/email/logo-ficv.png" alt="FICV">
<div class="c cab b"><p>FACULDADE INTERNACIONAL CIDADE VIVA</p><p>Credenciada pelo MEC - Portaria nº 35 de 19/01/2018</p><p>CNPJ: 09.491.298/0003-16</p></div>
<h1>${esc(titulo)}</h1>
<p class="corpo">${esc(corpo).replace(/\n/g, '<br>')}</p>
<p class="c b">${esc(localData)}</p>
<img class="ass" src="${o}/documentos/assinatura-secretaria-academica.png" alt="Secretaria Acadêmica">
<div class="end"><div>Rua Luzia Simões Bertolini, nº 100, Aeroclube</div><div>João Pessoa/PB - CEP: 58.036-630</div><div>(83) 3041-7471 · ficv.edu.br · faculdade@cidadeviva.org</div></div>
${rodape}
<script>window.onload=()=>setTimeout(()=>window.print(),500)</script></body></html>`
}
