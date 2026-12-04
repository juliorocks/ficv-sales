/** Mostra o contrato já preenchido: título, seções, tabelas de dados e cláusulas, com os campos que faltam em destaque. */
import React from 'react'
import { blocosDoContrato, type BlocoContrato } from '@/utils/contratoRender'

const REF = /^(CLÁUSULA \d+ª\.|PARÁGRAFO [A-ZÁÉÍÓÚ]+\.|ANEXO I)/

function Marcado({ t }: { t: string }) {
  return <>{t.split(/(«\w+»)/g).map((p, i) => (/^«\w+»$/.test(p) ? <mark key={i} className="rounded bg-amber-300/70 px-1 text-black">{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>))}</>
}
function Texto({ t }: { t: string }) {
  const m = t.match(REF)
  return m ? <><strong>{m[0]}</strong><Marcado t={t.slice(m[0].length)} /></> : <Marcado t={t} />
}

export function ContratoView({ texto }: { texto: string }) {
  const blocos: BlocoContrato[] = blocosDoContrato(texto)
  return (
    <div className="mx-auto max-w-3xl space-y-3 text-justify text-[13.5px] leading-relaxed text-[var(--text-main)]">
      {blocos.map((b, i) => {
        if (b.tipo === 'titulo') return <h3 key={i} className="pt-2 text-center text-base font-bold">{b.texto}</h3>
        if (b.tipo === 'secao') return <h4 key={i} className="pt-2 text-center text-sm font-bold uppercase tracking-wide">{b.texto}</h4>
        if (b.tipo === 'tabela') return (
          <div key={i} className="grid grid-cols-[minmax(7rem,12rem)_1fr] gap-x-3 gap-y-1 rounded-lg bg-[var(--bg-card-hover)] p-3 text-left">
            {b.linhas.map(([r, v], j) => <React.Fragment key={j}><span className="font-semibold">{r}:</span><span className="break-words"><Marcado t={v} /></span></React.Fragment>)}
          </div>
        )
        if (b.tipo === 'item') return <p key={i} className="pl-6"><Marcado t={b.texto} /></p>
        return <p key={i}><Texto t={b.texto} /></p>
      })}
    </div>
  )
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** HTML A4 para imprimir ou salvar em PDF (o comprovante de aceite entra depois, na função que grava o aceite). */
export function contratoHtml(textos: string[], titulo: string): string {
  const corpo = textos.map((t, n) => blocosDoContrato(t).map((b) => {
    if (b.tipo === 'titulo') return `<h1>${esc(b.texto)}</h1>`
    if (b.tipo === 'secao') return `<h2>${esc(b.texto)}</h2>`
    if (b.tipo === 'tabela') return `<table>${b.linhas.map(([r, v]) => `<tr><td class="r">${esc(r)}:</td><td>${esc(v)}</td></tr>`).join('')}</table>`
    if (b.tipo === 'item') return `<p class="i">${esc(b.texto)}</p>`
    const m = b.texto.match(REF)
    return `<p>${m ? `<b>${esc(m[0])}</b>${esc(b.texto.slice(m[0].length))}` : esc(b.texto)}</p>`
  }).join('')).map((h, n) => (n ? `<div class="pb"></div>${h}` : h)).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page{size:A4;margin:20mm 18mm}body{font-family:Georgia,'Times New Roman',serif;font-size:11pt;line-height:1.45;color:#000}
h1{text-align:center;font-size:14pt}h2{text-align:center;font-size:11pt;text-transform:uppercase;margin:16px 0 6px}
p{text-align:justify;margin:0 0 8px}p.i{padding-left:24px}table{width:100%;border-collapse:collapse;margin:6px 0 10px}
td{padding:2px 6px;vertical-align:top;border:1px solid #bbb}td.r{width:34%;font-weight:bold}.pb{page-break-after:always}
</style></head><body>${corpo}</body></html>`
}
