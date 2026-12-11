/**
 * Professores (Acadêmico): ficha completa no modelo do "Funcionário" do Sponte. Dados do Sponte entram pela carga
 * (`sync-sponte.mjs professores`) e o que a equipe editar aqui não é sobrescrito (`campos_editados`).
 * Dados pessoais, endereço e bancários ficam em `ac_professor_privado` (só admin).
 */
import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'
import { withTimeout } from '@/utils/withTimeout'
import { showError, showSuccess } from '@/utils/toast'
import { grupoDoCurso } from '@/utils/cursoNome'
import { Btn, CAMPO, Inp, AvatarDocente } from '../cpa/cpaUi'
import { Modal, Rot } from '../ava-admin/ui'
import { Barra } from './BarraAcademico'

export type Professor = {
  id: number; nome: string; email: string | null; ativo: boolean
  nome_completo?: string | null; titulacao?: string | null; cargo?: string | null; celular?: string | null; telefone?: string | null
  foto_url?: string | null; curriculo?: string | null; obs?: string | null; tipo_pagamento?: 'horista' | 'mensalista' | null
  data_admissao?: string | null; data_demissao?: string | null; sponte_funcionario_id?: number | null; campos_editados?: string[] | null; sincronizado_em?: string | null
}
type Priv = Partial<Record<'cpf' | 'rg' | 'nascimento' | 'sexo' | 'estado_civil' | 'cidade_natal' | 'cep' | 'endereco' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'carteira_profissional' | 'pis_pasep' | 'banco' | 'agencia' | 'conta' | 'cod_cliente_banco', string | null>>
type Oferta = { id: number; disciplina: string; semestre: string | null; periodo: string | null; ava_curso_id: number | null; turma_id: number | null }
type Dados = { professores: Professor[]; ofProf: { oferta_id: number; professor_id: number }[]; ofertas: Oferta[]; nomeAva: Map<number, string>; turmas: { id: number; nome: string }[] }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const T = (p: PromiseLike<any>) => withTimeout(p, 20000, 'Consulta')
const fmt = (d?: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—')
const SIT = (p: Professor) => (p.ativo ? 'Ativo' : 'Inativo')

export function ProfessoresGestao({ d }: { d: Dados }) {
  const [busca, setBusca] = useState(''); const [filtro, setFiltro] = useState<'todos' | 'ativos' | 'sem'>('ativos'); const [aberto, setAberto] = useState<Partial<Professor> | null>(null)
  const atuacao = useMemo(() => {
    const por = new Map<number, Oferta[]>(); const of = new Map(d.ofertas.map(o => [o.id, o]))
    for (const x of d.ofProf) { const o = of.get(x.oferta_id); if (o) por.set(x.professor_id, [...(por.get(x.professor_id) ?? []), o]) }
    return por
  }, [d])
  const cursosDe = (id: number) => [...new Set((atuacao.get(id) ?? []).map(o => grupoDoCurso((o.ava_curso_id && d.nomeAva.get(o.ava_curso_id)) || o.disciplina).nome))]
  const lista = d.professores.filter(p => (filtro === 'todos' || (filtro === 'ativos' ? p.ativo : (atuacao.get(p.id)?.length ?? 0) === 0)) && (!busca || norm(p.nome + (p.nome_completo ?? '')).includes(norm(busca))))
  return (
    <div className="space-y-4">
      <Barra>
        <div className="relative min-w-[180px] w-60 max-w-full"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" /><Inp value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar professor" className="pl-9" /></div>
        <div className="flex flex-wrap gap-1.5">{([['ativos', 'Ativos'], ['sem', 'Sem disciplinas'], ['todos', 'Todos']] as const).map(([k, n]) => (
          <button key={k} type="button" onClick={() => setFiltro(k)} aria-pressed={filtro === k} className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${filtro === k ? 'bg-primary text-white' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>{n}</button>))}</div>
        <Btn onClick={() => setAberto({ nome: '', ativo: true })}><Plus size={14} /> Novo professor</Btn>
      </Barra>
      <p className="text-xs text-[var(--text-muted)]">{lista.length} professores. Dados vindos do Sponte (Funcionários) e do AVA/Moodle; clique para abrir a ficha completa.</p>
      <div className="overflow-x-auto rounded-xl bg-[var(--bg-card)]">
        <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{['Professor', 'Cargo / titulação', 'Cursos', 'Disciplinas', 'Situação'].map(c => <th key={c} className="px-4 py-3 font-medium">{c}</th>)}</tr></thead>
          <tbody className="divide-y divide-[var(--border)]">
            {lista.map(p => (
              <tr key={p.id} onClick={() => setAberto(p)} className="cursor-pointer hover:bg-[var(--bg-card-hover)]">
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><AvatarDocente src={p.foto_url} nome={p.nome} tamanho={36} /><div><p className="font-medium text-[var(--text-main)]">{p.nome}</p>{p.email && <p className="text-xs text-[var(--text-muted)]">{p.email}</p>}</div></div></td>
                <td className="px-4 py-2.5 text-[var(--text-muted)]">{[p.titulacao, p.cargo].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-4 py-2.5 text-[var(--text-muted)]">{cursosDe(p.id).join(', ') || '—'}</td>
                <td className="px-4 py-2.5 tabular-nums">{atuacao.get(p.id)?.length ?? 0}</td>
                <td className="px-4 py-2.5">{SIT(p)}</td>
              </tr>
            ))}
          </tbody></table>
        {lista.length === 0 && <p className="py-10 text-center text-sm text-[var(--text-muted)]">Nada encontrado.</p>}
      </div>
      {aberto && <Ficha p={aberto} d={d} atuacao={aberto.id ? atuacao.get(aberto.id) ?? [] : []} onClose={() => setAberto(null)} />}
    </div>
  )
}

const ABAS = ['Dados', 'Endereço e contato', 'Profissional', 'Financeiro', 'Atuação', 'Observações'] as const

function Ficha({ p, d, atuacao, onClose }: { p: Partial<Professor>; d: Dados; atuacao: Oferta[]; onClose: () => void }) {
  const { user } = useAuth(); const admin = user?.role === 'admin'; const qc = useQueryClient()
  const [aba, setAba] = useState<(typeof ABAS)[number]>('Dados')
  const priv = useQuery({
    queryKey: ['ac_prof_priv', p.id], enabled: !!p.id && admin,
    queryFn: async () => { const r = await T(supabase.from('ac_professor_privado').select('*').eq('professor_id', p.id!).maybeSingle()); if (r.error) throw r.error; return (r.data ?? {}) as Priv },
  })
  const [f, setF] = useState<Professor>({ id: 0, nome: '', email: null, ativo: true, ...p } as Professor)
  const [g, setG] = useState<Priv | null>(null)
  const pv: Priv = g ?? priv.data ?? {}
  const setP = (k: keyof Priv, v: string) => setG({ ...pv, [k]: v })
  const set = (k: keyof Professor, v: any) => setF({ ...f, [k]: v })
  const val = (k: keyof Professor) => (f[k] as string | null) ?? ''
  const podeEditar = admin
  const campo = (rot: string, k: keyof Professor, tipo = 'text') => <div><Rot>{rot}</Rot><Inp type={tipo} disabled={!podeEditar} placeholder={`Digite ${rot.toLowerCase()}`} value={val(k)} onChange={e => set(k, e.target.value)} /></div>
  const campoP = (rot: string, k: keyof Priv, tipo = 'text') => <div><Rot>{rot}</Rot><Inp type={tipo} disabled={!podeEditar} placeholder={`Digite ${rot.toLowerCase()}`} value={pv[k] ?? ''} onChange={e => setP(k, e.target.value)} /></div>
  const fotoRef = useRef<HTMLInputElement>(null)

  const salvar = useMutation({
    mutationFn: async () => {
      if (!f.nome.trim()) throw new Error('Informe o nome.')
      await supabase.auth.getSession()
      const campos = ['nome', 'nome_completo', 'email', 'titulacao', 'cargo', 'celular', 'telefone', 'curriculo', 'obs', 'tipo_pagamento', 'data_admissao', 'data_demissao', 'ativo', 'foto_url'] as const
      const dados: Record<string, any> = {}; const editados = new Set(f.campos_editados ?? [])
      for (const k of campos) { const novo = f[k] === '' ? null : f[k]; if (novo !== ((p as any)[k] ?? null)) { dados[k] = novo; editados.add(k) } }
      if (g) for (const k of Object.keys(g) as (keyof Priv)[]) if ((g[k] ?? '') !== ((priv.data ?? {})[k] ?? '')) editados.add(k)
      dados.nome = f.nome.trim(); dados.campos_editados = [...editados]
      let id = f.id
      if (id) { const r = await T(supabase.from('ac_professores').update(dados).eq('id', id).select('id')); if (r.error) throw r.error; if (!r.data?.length) throw new Error('Nada foi salvo (sem permissão?).') }
      else { const r = await T(supabase.from('ac_professores').insert(dados).select('id').single()); if (r.error) throw r.error; id = r.data.id }
      if (g) {
        const lim = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v === '' ? null : v]))
        const r = await T(supabase.from('ac_professor_privado').upsert({ professor_id: id, ...lim, atualizado_em: new Date().toISOString() }, { onConflict: 'professor_id' }).select('professor_id'))
        if (r.error) throw r.error
      }
    },
    onSuccess: () => { showSuccess('Salvo.'); qc.invalidateQueries({ queryKey: ['academico'] }); qc.invalidateQueries({ queryKey: ['ac_prof_priv', p.id] }); onClose() },
    onError: (e: Error) => showError(e.message),
  })

  const enviarFoto = async (arq: File) => {
    try {
      if (!f.id) throw new Error('Salve o professor antes de enviar a foto.')
      const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Imagem inválida.')); i.src = URL.createObjectURL(arq) })
      const L = 400, cv = document.createElement('canvas'); cv.width = L; cv.height = L
      const lado = Math.min(img.width, img.height); cv.getContext('2d')!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, L, L)
      const blob: Blob = await new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('Falha ao preparar a foto.'))), 'image/jpeg', 0.85))
      await supabase.auth.getSession()
      const caminho = `prof-${f.id}-${Date.now()}.jpg`
      const up = await supabase.storage.from('professores-fotos').upload(caminho, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error
      const url = supabase.storage.from('professores-fotos').getPublicUrl(caminho).data.publicUrl
      const r = await T(supabase.from('ac_professores').update({ foto_url: url, campos_editados: [...new Set([...(f.campos_editados ?? []), 'foto_url'])] }).eq('id', f.id).select('id')); if (r.error) throw r.error
      set('foto_url', url); qc.invalidateQueries({ queryKey: ['academico'] }); showSuccess('Foto atualizada.')
    } catch (e: any) { showError(e.message ?? 'Não foi possível enviar a foto.') }
  }

  const unir = useMutation({
    mutationFn: async (destino: number) => { const r = await supabase.rpc('ac_professor_unir', { p_origem: f.id, p_destino: destino }); if (r.error) throw r.error },
    onSuccess: () => { showSuccess('Cadastros unidos.'); qc.invalidateQueries({ queryKey: ['academico'] }); onClose() },
    onError: (e: Error) => showError(e.message),
  })
  const [uniao, setUniao] = useState('')

  return (
    <Modal titulo={f.id ? `Professor · ${f.nome}` : 'Novo professor'} largura="max-w-4xl" onClose={onClose}>
      <div className="p-5 pt-3">
        <div className="flex items-center gap-4">
          <div className="relative"><AvatarDocente src={f.foto_url} nome={f.nome} tamanho={88} />
            {podeEditar && <button type="button" onClick={() => fotoRef.current?.click()} aria-label="Trocar foto" className="absolute -bottom-1 -right-1 rounded-full bg-primary p-1.5 text-white shadow"><Camera size={14} /></button>}
            <input ref={fotoRef} type="file" accept="image/*" hidden onChange={e => { const a = e.target.files?.[0]; if (a) enviarFoto(a); e.target.value = '' }} /></div>
          <div className="min-w-0 flex-1"><p className="truncate text-lg font-semibold text-[var(--text-main)]">{f.nome_completo || f.nome || 'Novo professor'}</p>
            <p className="text-xs text-[var(--text-muted)]">{[f.titulacao, f.cargo, f.sponte_funcionario_id ? `Sponte #${f.sponte_funcionario_id}` : 'sem ligação com o Sponte'].filter(Boolean).join(' · ')}{f.sincronizado_em ? ` · lido do Sponte em ${new Date(f.sincronizado_em).toLocaleDateString('pt-BR')}` : ''}</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!podeEditar} checked={f.ativo} onChange={e => set('ativo', e.target.checked)} /> Ativo</label>
        </div>
        <div className="mt-4 flex flex-wrap gap-1 border-b border-[var(--border)]">
          {ABAS.map(a => <button key={a} type="button" onClick={() => setAba(a)} className="-mb-px border-b-2 px-3 py-2 text-sm font-medium" style={aba === a ? { borderColor: 'var(--primary)', color: 'var(--text-main)' } : { borderColor: 'transparent', color: 'var(--text-muted)' }}>{a}</button>)}
        </div>
        {!admin && <p className="mt-3 text-xs text-amber-500">Somente o administrador edita a ficha e vê os dados pessoais e bancários.</p>}
        <div className="grid gap-x-4 sm:grid-cols-2">
          {aba === 'Dados' && <>
            {campo('Nome / apelido', 'nome')}{campo('Nome completo', 'nome_completo')}
            {campo('E-mail', 'email', 'email')}
            <div><Rot>Titulação</Rot><select disabled={!podeEditar} className={CAMPO} value={val('titulacao')} onChange={e => set('titulacao', e.target.value)}><option value="">—</option>{['Esp.', 'Ms.', 'Dr.', 'Dra.', 'Pós-doutor(a)'].map(x => <option key={x}>{x}</option>)}</select></div>
            {campo('Cargo', 'cargo')}
            {admin && <>{campoP('CPF', 'cpf')}{campoP('RG', 'rg')}{campoP('Data de nascimento', 'nascimento', 'date')}
              <div><Rot>Gênero</Rot><select disabled={!podeEditar} className={CAMPO} value={pv.sexo ?? ''} onChange={e => setP('sexo', e.target.value)}><option value="">—</option><option>Masculino</option><option>Feminino</option></select></div>
              {campoP('Estado civil', 'estado_civil')}{campoP('Cidade natal', 'cidade_natal')}</>}
          </>}
          {aba === 'Endereço e contato' && <>
            {campo('Celular', 'celular')}{campo('Telefone', 'telefone')}
            {admin && <>{campoP('CEP', 'cep')}{campoP('Rua / avenida', 'endereco')}{campoP('Número', 'numero')}{campoP('Complemento', 'complemento')}{campoP('Bairro', 'bairro')}{campoP('Cidade', 'cidade')}</>}
          </>}
          {aba === 'Profissional' && <>
            <div><Rot>Tipo de pagamento</Rot><select disabled={!podeEditar} className={CAMPO} value={val('tipo_pagamento')} onChange={e => set('tipo_pagamento', e.target.value)}><option value="">—</option><option value="horista">Horista</option><option value="mensalista">Mensalista</option></select></div>
            {admin && campoP('Carteira profissional', 'carteira_profissional')}{admin && campoP('PIS/PASEP', 'pis_pasep')}
            {campo('Data de admissão', 'data_admissao', 'date')}{campo('Data de demissão', 'data_demissao', 'date')}
            <div className="sm:col-span-2"><Rot>Currículo</Rot><textarea disabled={!podeEditar} className={CAMPO + ' min-h-[140px]'} placeholder="Formação, experiência e publicações" value={val('curriculo')} onChange={e => set('curriculo', e.target.value)} /></div>
          </>}
          {aba === 'Financeiro' && (admin ? <>{campoP('Banco', 'banco')}{campoP('Agência', 'agencia')}{campoP('Conta', 'conta')}{campoP('Código do cliente no banco', 'cod_cliente_banco')}
            <p className="text-xs text-[var(--text-muted)] sm:col-span-2 mt-2">O Sponte não envia dados bancários nem tipo de pagamento: preencha aqui. Visível só para o administrador.</p></> : <p className="py-6 text-sm text-[var(--text-muted)] sm:col-span-2">Dados bancários são restritos ao administrador.</p>)}
          {aba === 'Observações' && <div className="sm:col-span-2"><Rot>Observações</Rot><textarea disabled={!podeEditar} className={CAMPO + ' min-h-[160px]'} placeholder="Anotações sobre o professor" value={val('obs')} onChange={e => set('obs', e.target.value)} /></div>}
        </div>
        {aba === 'Atuação' && <Atuacao atuacao={atuacao} d={d} />}
        {admin && aba === 'Dados' && f.id > 0 && (
          <div className="mt-6 rounded-xl bg-[var(--bg-card-hover)] p-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Cadastro duplicado?</p>
            <p className="mb-2 text-xs text-[var(--text-muted)]">Passa as disciplinas deste cadastro para outro professor e apaga este.</p>
            <div className="flex gap-2"><select className={CAMPO} value={uniao} onChange={e => setUniao(e.target.value)}><option value="">Unir com…</option>{d.professores.filter(x => x.id !== f.id).map(x => <option key={x.id} value={x.id}>{x.nome_completo || x.nome}</option>)}</select>
              <Btn variant="ghost" disabled={!uniao || unir.isPending} onClick={() => { if (confirm(`Unir "${f.nome}" com o cadastro escolhido? Este cadastro será apagado.`)) unir.mutate(Number(uniao)) }}><Trash2 size={14} /> Unir</Btn></div>
          </div>)}
        <div className="mt-5 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Fechar</Btn>
          {podeEditar && <Btn disabled={salvar.isPending} onClick={() => salvar.mutate()}>{salvar.isPending && <Loader2 size={14} className="animate-spin" />} Salvar</Btn>}</div>
      </div>
    </Modal>
  )
}

function Atuacao({ atuacao, d }: { atuacao: Oferta[]; d: Dados }) {
  const linhas = [...atuacao].map(o => { const g = grupoDoCurso((o.ava_curso_id && d.nomeAva.get(o.ava_curso_id)) || o.disciplina); return { o, curso: g.nome, turma: d.turmas.find(t => t.id === o.turma_id)?.nome } })
    .sort((a, b) => String(b.o.semestre ?? '').localeCompare(String(a.o.semestre ?? '')) || a.o.disciplina.localeCompare(b.o.disciplina))
  const cursos = [...new Set(linhas.map(l => l.curso))]
  if (!linhas.length) return <p className="py-8 text-center text-sm text-[var(--text-muted)]">Nenhuma disciplina ligada a este professor ainda.</p>
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs text-[var(--text-muted)]">{linhas.length} disciplinas em {cursos.length} {cursos.length === 1 ? 'curso' : 'cursos'}: {cursos.join(', ')}. Para mudar, edite a disciplina em Disciplinas ofertadas.</p>
      <div className="max-h-[360px] overflow-auto rounded-xl ring-1 ring-[var(--border)]"><table className="w-full text-sm">
        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{['Disciplina', 'Curso', 'Período', 'Semestre', 'Turma'].map(c => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-[var(--border)]">{linhas.map(({ o, curso, turma }) => <tr key={o.id}><td className="px-3 py-2 uppercase">{o.disciplina}</td><td className="px-3 py-2">{curso}</td><td className="px-3 py-2">{o.periodo ?? '—'}</td><td className="px-3 py-2">{o.semestre ?? '—'}</td><td className="px-3 py-2">{turma ?? '—'}</td></tr>)}</tbody></table></div>
    </div>
  )
}
