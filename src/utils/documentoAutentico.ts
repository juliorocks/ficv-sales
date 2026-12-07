/**
 * Autenticidade dos documentos oficiais (histórico escolar, certificados, contratos, declarações): registra a emissão no servidor
 * (código público, hash SHA-256, IP, quem emitiu: edge function documento-emitir) e monta o rodapé com QR code para a página pública /verificar/<código>.
 * Documento novo = chamar emitirDocumento() com o conteúdo exato que vai ser impresso e acrescentar rodapeAutenticidade() ao HTML.
 */
import QRCode from 'qrcode'
import { supabase } from '@/lib/supabase'

export type DocumentoEmitido = { codigo: string; hash: string; emitido_em: string }
export type TipoDocumento = 'historico_escolar' | 'certificado_matricula' | 'declaracao_matricula' | 'declaracao_falta' | 'declaracao_provas' | 'contrato_matricula'

export async function emitirDocumento(d: { tipo: TipoDocumento; alunoId?: number | null; alunoNome: string; curso?: string | null; conteudo: Record<string, unknown> }): Promise<DocumentoEmitido> {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/documento-emitir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` },
    body: JSON.stringify({ action: 'emitir', tipo: d.tipo, aluno_id: d.alunoId ?? null, aluno_nome: d.alunoNome, curso: d.curso ?? null, conteudo: d.conteudo }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.codigo) throw new Error(j.error ?? 'Não foi possível registrar o documento.')
  return j as DocumentoEmitido
}

export const urlVerificacao = (codigo: string) => `${window.location.origin}/verificar/${codigo}`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

/** Bloco HTML (QR + código + link + hash + data) para o fim de qualquer documento impresso. */
export async function rodapeAutenticidade(doc: DocumentoEmitido): Promise<string> {
  const url = urlVerificacao(doc.codigo)
  const svg = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
  const quando = new Date(doc.emitido_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })
  return `<div style="display:flex;gap:12px;align-items:center;border:1px solid #000;padding:8px 10px;margin-top:18px;page-break-inside:avoid;font-family:Arial,Helvetica,sans-serif">
<div style="width:92px;height:92px;flex:none">${svg.replace('<svg ', '<svg style="width:92px;height:92px" ')}</div>
<div style="font-size:9.5px;line-height:1.45;min-width:0"><b style="font-size:10.5px">DOCUMENTO COM AUTENTICIDADE VERIFICÁVEL</b><br>
Código: <b>${esc(doc.codigo)}</b> · Emitido em ${esc(quando)}<br>
Confira em <b>${esc(url)}</b> (ou leia o QR code).<br>
<span style="word-break:break-all">Hash SHA-256: ${esc(doc.hash)}</span><br>
Emitido pela Faculdade Internacional Cidade Viva. A emissão (data, IP e responsável) fica registrada; qualquer alteração no documento impresso invalida a verificação.</div></div>`
}

export const NOME_TIPO: Record<string, string> = {
  historico_escolar: 'Histórico escolar', certificado_matricula: 'Certificado de matrícula', declaracao_matricula: 'Declaração de matrícula',
  declaracao_falta: 'Declaração de falta', declaracao_provas: 'Declaração de provas', contrato_matricula: 'Contrato de matrícula',
}

/** Revoga um documento emitido (só admin): a verificação pública passa a mostrar "revogado". */
export async function revogarDocumento(codigo: string, motivo: string): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/documento-emitir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` },
    body: JSON.stringify({ action: 'revogar', codigo, motivo }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? 'Não foi possível revogar.')
}
