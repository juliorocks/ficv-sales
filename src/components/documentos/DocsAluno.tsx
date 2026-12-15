import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Clock, Download, FileText, Loader2, Settings2, Trash2, Upload, X, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withTimeout } from '../../utils/withTimeout'
import { extractFnErrorMessage } from '../../utils/functionsError'

/** Documentos do aluno: o aluno envia no Portal, a secretaria envia/confere no Prontuário. Função `aluno-docs`. */
export type DocArq = { id: string; nome: string; origem: 'aluno' | 'secretaria'; status: 'enviado' | 'aprovado' | 'recusado'; motivo_recusa: string | null; enviado_em: string; enviado_por_nome: string | null; visivel_aluno: boolean; tamanho: number | null }
export type DocTipoSt = { id: number; nome: string; descricao: string | null; obrigatorio: boolean; nivel: string; status: 'pendente' | 'enviado' | 'aprovado' | 'recusado'; doc: DocArq | null }
export type DocsResumo = { tipos: DocTipoSt[]; extras: DocArq[]; pendentes: { id: number; nome: string; status: string }[]; prazo: string; dias_restantes: number; prazo_dias: number; nivel_conhecido: boolean }

export async function docsCall<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await withTimeout(supabase.functions.invoke('aluno-docs', { body: { action, ...payload } }), 60000, 'aluno-docs')
  if (error) throw new Error(await extractFnErrorMessage(error, 'Não foi possível concluir agora.'))
  if ((data as any)?.error) throw new Error((data as any).error)
  return data as T
}

const dt = (d?: string | null) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '—'
const lerBase64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error('Não foi possível ler o arquivo.')); r.readAsDataURL(f) })

export function useDocs(modo: 'aluno' | 'equipe', cpf?: string, alunoId?: number) {
  return useQuery<DocsResumo>({
    queryKey: ['aluno-docs', modo, cpf ?? ''], enabled: modo === 'aluno' || !!cpf, staleTime: 60_000, retry: 0,
    queryFn: () => docsCall<DocsResumo>(modo === 'aluno' ? 'meus' : 'listar', { cpf, aluno_id: alunoId }),
  })
}

/** Faixa de alerta no Início do Portal: documentos obrigatórios pendentes e quantos dias faltam. */
export function AvisoDocumentos({ onGo }: { onGo: () => void }) {
  const q = useDocs('aluno')
  const r = q.data
  if (!r || r.pendentes.length === 0) return null
  const venc = r.dias_restantes < 0
  const nomes = r.pendentes.map(p => p.nome)
  const resumo = nomes.length <= 3 ? nomes.join(', ') : `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}`
  return (
    <div className={`flex items-center gap-3 rounded-xl border p-4 ${venc ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
      <AlertCircle className={`h-5 w-5 shrink-0 ${venc ? 'text-red-400' : 'text-amber-400'}`} />
      <div className="min-w-0 flex-1 text-sm text-[var(--text-main)]">
        <p className="font-semibold">{venc ? `O prazo para completar seu cadastro venceu em ${dt(r.prazo)}.` : `Complete seu cadastro: envie seus documentos até ${dt(r.prazo)} (${r.dias_restantes === 0 ? 'hoje é o último dia' : `${r.dias_restantes} dia${r.dias_restantes === 1 ? '' : 's'}`}).`}</p>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">Pendentes: {resumo}.</p>
      </div>
      <button onClick={onGo} className="shrink-0 text-xs font-semibold text-[var(--primary)] hover:underline">Enviar documentos →</button>
    </div>
  )
}

const ST = {
  pendente: { t: 'Pendente', c: 'bg-amber-500/15 text-amber-600', i: Clock },
  enviado: { t: 'Em análise', c: 'bg-blue-500/15 text-blue-600', i: Clock },
  aprovado: { t: 'Aprovado', c: 'bg-emerald-500/15 text-emerald-600', i: CheckCircle2 },
  recusado: { t: 'Recusado', c: 'bg-red-500/15 text-red-600', i: XCircle },
} as const

export function DocsLista({ modo, cpf, alunoId }: { modo: 'aluno' | 'equipe'; cpf?: string; alunoId?: number }) {
  const qc = useQueryClient()
  const q = useDocs(modo, cpf, alunoId)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [config, setConfig] = useState(false)
  const [recusando, setRecusando] = useState<DocArq | null>(null)
  const [novo, setNovo] = useState<{ nome: string; visivel: boolean; arq: File | null } | null>(null)
  const equipe = modo === 'equipe'
  const chave = ['aluno-docs', modo, cpf ?? '']
  const pronto = (r: any) => { if (r?.tipos) qc.setQueryData(chave, r); else qc.invalidateQueries({ queryKey: chave }) }

  const rodar = async (id: string, fn: () => Promise<any>) => { setErro(''); setOcupado(id); try { pronto(await fn()) } catch (e: any) { setErro(e.message) } finally { setOcupado(null) } }
  const enviar = (f: File, extra: Record<string, unknown>, id: string) => rodar(id, async () => {
    if (f.size > 6 * 1024 * 1024) throw new Error('O arquivo deve ter até 6 MB.')
    return docsCall('enviar', { cpf, aluno_id: alunoId, mime: f.type, nome_arquivo: f.name, base64: await lerBase64(f), ...extra })
  })
  const baixar = (d: DocArq) => rodar('b' + d.id, async () => {
    const r = await docsCall<{ nome_arquivo: string; mime: string; base64: string }>('baixar', { id: d.id, cpf })
    const bin = atob(r.base64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    const url = URL.createObjectURL(new Blob([u], { type: r.mime })); const a = document.createElement('a'); a.href = url; a.download = r.nome_arquivo; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
    return null
  })
  const remover = (d: DocArq) => confirm(`Remover "${d.nome}"?`) && rodar('x' + d.id, () => docsCall('excluir', { id: d.id, cpf }))
  const revisar = (d: DocArq, status: 'aprovado' | 'recusado', motivo?: string) => rodar('r' + d.id, () => docsCall('revisar', { id: d.id, cpf, status, motivo }))

  if (q.isLoading) return <p className="flex items-center gap-2 py-8 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" /> Carregando documentos…</p>
  if (q.error || !q.data) return <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-500">{(q.error as Error)?.message ?? 'Não foi possível carregar os documentos.'}</p>
  const r = q.data
  const obrig = r.tipos.filter(t => t.obrigatorio)
  const ok = obrig.filter(t => t.status === 'aprovado' || t.status === 'enviado').length
  const venc = r.dias_restantes < 0

  const Acoes = ({ d }: { d: DocArq }) => (
    <span className="flex shrink-0 items-center gap-1">
      <button title="Baixar" onClick={() => baixar(d)} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-main)]">{ocupado === 'b' + d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</button>
      {equipe && d.status !== 'aprovado' && <button onClick={() => revisar(d, 'aprovado')} className="rounded-lg bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-600 hover:bg-emerald-500/25">Aprovar</button>}
      {equipe && d.status !== 'recusado' && <button onClick={() => setRecusando(d)} className="rounded-lg bg-red-500/15 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-500/25">Recusar</button>}
      {(equipe || (d.origem === 'aluno' && d.status !== 'aprovado')) && <button title="Remover" onClick={() => remover(d)} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-red-500"><Trash2 className="h-4 w-4" /></button>}
    </span>
  )

  return (
    <div className="space-y-4">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${r.pendentes.length === 0 ? 'border-emerald-500/30 bg-emerald-500/10' : venc ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
        <div className="text-sm text-[var(--text-main)]">
          {r.pendentes.length === 0
            ? <p className="font-semibold">Cadastro completo: todos os documentos obrigatórios foram enviados.</p>
            : <><p className="font-semibold">{r.pendentes.length} documento{r.pendentes.length === 1 ? '' : 's'} obrigatório{r.pendentes.length === 1 ? '' : 's'} pendente{r.pendentes.length === 1 ? '' : 's'}</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{venc ? `Prazo vencido em ${dt(r.prazo)}` : `Prazo: ${dt(r.prazo)} (${r.dias_restantes} dia${r.dias_restantes === 1 ? '' : 's'})`} · {ok} de {obrig.length} entregues</p></>}
        </div>
        {equipe && <button onClick={() => setConfig(true)} className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium hover:text-primary"><Settings2 className="h-3.5 w-3.5" /> Configurar documentos</button>}
      </div>
      {erro && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{erro}</p>}
      {!r.nivel_conhecido && <p className="text-xs text-[var(--text-muted)]">O nível do aluno (graduação ou pós) ainda não é conhecido, então só aparecem os documentos comuns a todos.</p>}

      <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
        {r.tipos.map(t => {
          const s = ST[t.status]; const I = s.i
          const livre = t.status === 'pendente' || t.status === 'recusado' || (t.status === 'enviado') || equipe
          return (
            <div key={t.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--text-main)]">{t.nome} {t.obrigatorio ? <span className="text-[10px] font-semibold uppercase text-red-500">obrigatório</span> : <span className="text-[10px] uppercase text-[var(--text-muted)]">opcional</span>}</p>
                {t.descricao && <p className="text-xs text-[var(--text-muted)]">{t.descricao}</p>}
                {t.doc && <p className="mt-0.5 text-xs text-[var(--text-muted)]">Enviado em {dt(t.doc.enviado_em)}{t.doc.origem === 'secretaria' ? ` pela secretaria${t.doc.enviado_por_nome ? ` (${t.doc.enviado_por_nome})` : ''}` : ''}</p>}
                {t.doc?.status === 'recusado' && t.doc.motivo_recusa && <p className="mt-0.5 text-xs font-medium text-red-500">Motivo: {t.doc.motivo_recusa}</p>}
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.c}`}><I className="h-3 w-3" /> {s.t}</span>
              {t.doc && <Acoes d={t.doc} />}
              {livre && !(t.status === 'aprovado' && !equipe) && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
                  {ocupado === 't' + t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} {t.doc ? 'Reenviar' : 'Enviar'}
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" disabled={!!ocupado} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f, { tipo_id: t.id }, 't' + t.id) }} />
                </label>
              )}
            </div>
          )
        })}
        {r.tipos.length === 0 && <p className="p-6 text-center text-sm text-[var(--text-muted)]">Nenhum documento configurado.</p>}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{equipe ? 'Outros documentos' : 'Documentos enviados a você pela secretaria'}</p>
          {equipe && <button onClick={() => setNovo({ nome: '', visivel: true, arq: null })} className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium hover:text-primary"><Upload className="h-3.5 w-3.5" /> Enviar documento ao aluno</button>}
        </div>
        {r.extras.length === 0 ? <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">Nenhum documento.</p> : (
          <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
            {r.extras.map(d => (
              <div key={d.id} className="flex flex-wrap items-center gap-3 p-4">
                <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-[var(--text-main)]">{d.nome}</p>
                  <p className="text-xs text-[var(--text-muted)]">{dt(d.enviado_em)} · {d.origem === 'secretaria' ? `secretaria${d.enviado_por_nome ? ` (${d.enviado_por_nome})` : ''}` : 'enviado pelo aluno'}{equipe && d.origem === 'secretaria' && !d.visivel_aluno ? ' · oculto do aluno' : ''}</p></div>
                <Acoes d={d} />
              </div>
            ))}
          </div>
        )}
      </div>

      {recusando && createPortal(<Recusa d={recusando} onFechar={() => setRecusando(null)} onOk={m => { const d = recusando; setRecusando(null); revisar(d, 'recusado', m) }} />, document.body)}
      {novo && createPortal(
        <Janela titulo="Enviar documento ao aluno" onFechar={() => setNovo(null)}>
          <div className="space-y-3">
            <input autoFocus value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} placeholder="Nome do documento (ex.: Contrato assinado)" className="w-full rounded-lg px-3 py-2 text-sm" />
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setNovo({ ...novo, arq: e.target.files?.[0] ?? null })} className="w-full text-sm" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={novo.visivel} onChange={e => setNovo({ ...novo, visivel: e.target.checked })} /> O aluno pode ver este documento no Portal</label>
            <div className="flex justify-end gap-2"><button onClick={() => setNovo(null)} className="rounded-lg px-3 py-2 text-sm">Cancelar</button>
              <button disabled={!novo.arq || !novo.nome.trim() || !!ocupado} onClick={() => { const n = novo; setNovo(null); enviar(n.arq!, { nome: n.nome.trim(), visivel_aluno: n.visivel }, 'novo') }} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Enviar</button></div>
          </div>
        </Janela>, document.body)}
      {config && createPortal(<ConfigDocs onFechar={() => { setConfig(false); qc.invalidateQueries({ queryKey: ['aluno-docs'] }) }} />, document.body)}
    </div>
  )
}

function Janela({ titulo, onFechar, children, largo }: { titulo: string; onFechar: () => void; children: React.ReactNode; largo?: boolean }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-10" onClick={onFechar}>
      <div className={`w-full ${largo ? 'max-w-3xl' : 'max-w-md'} rounded-2xl bg-[var(--bg-card-hover)] p-5 text-[var(--text-main)] shadow-2xl`} onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-base font-semibold">{titulo}</h3><button onClick={onFechar} aria-label="Fechar" className="rounded-full p-1.5 hover:bg-[var(--bg-card)]"><X className="h-4 w-4" /></button></div>
        {children}
      </div>
    </div>
  )
}

function Recusa({ d, onFechar, onOk }: { d: DocArq; onFechar: () => void; onOk: (m: string) => void }) {
  const [m, setM] = useState('')
  return (
    <Janela titulo={`Recusar · ${d.nome}`} onFechar={onFechar}>
      <textarea autoFocus value={m} onChange={e => setM(e.target.value)} rows={3} placeholder="Diga ao aluno o que corrigir (ex.: foto ilegível, falta o verso)" className="w-full rounded-lg px-3 py-2 text-sm" />
      <div className="mt-3 flex justify-end gap-2"><button onClick={onFechar} className="rounded-lg px-3 py-2 text-sm">Cancelar</button><button disabled={!m.trim()} onClick={() => onOk(m.trim())} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Recusar</button></div>
    </Janela>
  )
}

type Tipo = { id?: number; nome: string; descricao: string | null; nivel: string; obrigatorio: boolean; ativo: boolean; ordem: number }
function ConfigDocs({ onFechar }: { onFechar: () => void }) {
  const q = useQuery<{ tipos: Tipo[]; config: { prazo_dias: number; vigencia_desde: string; limite_email_dia: number; aviso_ativo: boolean } }>({ queryKey: ['doc-tipos'], queryFn: () => docsCall('tipos'), staleTime: 0 })
  const [prazo, setPrazo] = useState<string>('')
  const [limite, setLimite] = useState<string>('')
  const [aviso, setAviso] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const ref = useRef(0)
  const tipos = q.data?.tipos ?? []
  const falha = (e: any) => setMsg(e.message)
  const salvar = async (t: Tipo) => { setMsg(''); try { await docsCall('tipos_salvar', { tipo: t }); await q.refetch(); setMsg('Salvo.') } catch (e) { falha(e) } }
  const excluir = async (t: Tipo) => { if (!confirm(`Excluir "${t.nome}"? Os arquivos já enviados ficam guardados como "outros documentos".`)) return; try { await docsCall('tipo_excluir', { id: t.id }); await q.refetch() } catch (e) { falha(e) } }
  return (
    <Janela titulo="Documentos obrigatórios" onFechar={onFechar} largo>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-[var(--bg-card)] p-3 text-sm">
        <span>Prazo para o aluno enviar:</span>
        <input type="number" min={1} max={365} value={prazo || q.data?.config.prazo_dias || 30} onChange={e => setPrazo(e.target.value)} className="w-20 rounded-lg px-2 py-1" /> <span>dias após a matrícula</span>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={aviso ?? q.data?.config.aviso_ativo ?? true} onChange={e => setAviso(e.target.checked)} /> Avisar por e-mail (7, 3 e 1 dia antes e 3 dias depois do prazo)</label>
        <span>até</span><input type="number" min={1} max={2000} value={limite || q.data?.config.limite_email_dia || 40} onChange={e => setLimite(e.target.value)} className="w-20 rounded-lg px-2 py-1" /><span>e-mails por dia</span>
        <button onClick={async () => { try { await docsCall('config_salvar', { prazo_dias: Number(prazo || q.data?.config.prazo_dias), limite_email_dia: Number(limite || q.data?.config.limite_email_dia), aviso_ativo: aviso ?? q.data?.config.aviso_ativo ?? true }); setMsg('Configuração salva.') } catch (e) { falha(e) } }} className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white">Salvar</button>
        <span className="w-full text-xs text-[var(--text-muted)]">Quem já era aluno antes de {q.data ? dt(q.data.config.vigencia_desde) : '…'} conta o prazo a partir dessa data.</span>
      </div>
      {msg && <p className="mb-2 text-xs text-[var(--text-muted)]">{msg}</p>}
      <div className="max-h-[50vh] space-y-2 overflow-y-auto">
        {tipos.map(t => <LinhaTipo key={t.id} t={t} onSalvar={salvar} onExcluir={() => excluir(t)} />)}
        <LinhaTipo key={'novo' + ref.current} t={{ nome: '', descricao: null, nivel: 'todos', obrigatorio: true, ativo: true, ordem: tipos.length + 1 }} novo onSalvar={async t => { await salvar(t); ref.current++ }} />
      </div>
    </Janela>
  )
}

function LinhaTipo({ t, onSalvar, onExcluir, novo }: { t: Tipo; onSalvar: (t: Tipo) => void; onExcluir?: () => void; novo?: boolean }) {
  const [v, setV] = useState(t)
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-card)] p-2.5">
      <input value={v.nome} onChange={e => setV({ ...v, nome: e.target.value })} placeholder={novo ? 'Novo documento (ex.: Título de eleitor)' : 'Nome'} className="min-w-[180px] flex-1 rounded-lg px-2 py-1.5 text-sm" />
      <select value={v.nivel} onChange={e => setV({ ...v, nivel: e.target.value })} className="rounded-lg px-2 py-1.5 text-sm"><option value="todos">Todos</option><option value="graduacao">Graduação</option><option value="pos">Pós</option></select>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={v.obrigatorio} onChange={e => setV({ ...v, obrigatorio: e.target.checked })} /> Obrigatório</label>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={v.ativo} onChange={e => setV({ ...v, ativo: e.target.checked })} /> Ativo</label>
      <button disabled={!v.nome.trim()} onClick={() => { onSalvar(v); if (novo) setV({ ...t, nome: '' }) }} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{novo ? 'Incluir' : 'Salvar'}</button>
      {onExcluir && <button onClick={onExcluir} className="p-1.5 text-[var(--text-muted)] hover:text-red-500"><Trash2 className="h-4 w-4" /></button>}
    </div>
  )
}
