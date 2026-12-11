/**
 * Duplicar período (Acadêmico > Cursos): copia um período já montado (ex.: Direito 2027.1) para o seguinte,
 * só com o que a equipe marcar. Alunos e matrículas NÃO são copiados. Escrita direta (RLS admin).
 */
import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { showError, showSuccess } from '@/utils/toast'
import { Btn, Inp } from '../cpa/cpaUi'
import { Modal, Rot } from '../ava-admin/ui'
import { grupoDoCurso } from '@/utils/cursoNome'

type Programa = { id: number; nome: string }
type Dados = {
  turmas: { id: number; nome: string; periodo: string | null; programa_id: number | null }[]
  ofertas: { id: number; ava_curso_id: number | null; disciplina: string; semestre: string | null; periodo: string | null; nivel: string; turno_id: number | null; sala_id: number | null; ativo: boolean }[]
  ofProf: { oferta_id: number; professor_id: number }[]
  nomeAva: Map<number, string>
}

const SEM = /(\d{4})\.([12])/
/** 2027.1 → 2027.2; 2027.2 → 2028.1 */
export function proximoSemestre(s: string | null) {
  const m = s?.match(SEM); if (!m) return ''
  return m[2] === '1' ? `${m[1]}.2` : `${Number(m[1]) + 1}.1`
}
const indice = (s: string) => { const m = s.match(SEM); return m ? Number(m[1]) * 2 + Number(m[2]) : 0 }

/** Soma meses mantendo "último dia do mês" quando a data original era o último dia. */
function somarMeses(d: string | null, meses: number) {
  if (!d || !meses) return d
  const [a, m, di] = d.split('-').map(Number)
  const ultimo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const t = new Date(Date.UTC(a, m - 1 + meses, 1))
  const dia = di === ultimo(a, m) ? ultimo(t.getUTCFullYear(), t.getUTCMonth() + 1) : Math.min(di, ultimo(t.getUTCFullYear(), t.getUTCMonth() + 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function DuplicarPeriodo({ programas, rotulo, d, onClose }: { programas: Programa[]; rotulo: string; d: Dados; onClose: () => void }) {
  const qc = useQueryClient()
  const antigo = useMemo(() => rotulo.match(SEM)?.[0] ?? '', [rotulo])
  const [novo, setNovo] = useState(proximoSemestre(antigo))
  const [turmas, setTurmas] = useState(true)
  const [datas, setDatas] = useState(true)
  const [matricula, setMatricula] = useState(true)
  const [disciplinas, setDisciplinas] = useState(true)
  const [profs, setProfs] = useState(true)
  const valido = SEM.test(antigo) && SEM.test(novo) && novo !== antigo
  /** Disciplinas do semestre antigo que pertencem ao curso (pelo mesmo agrupamento por nome usado na tela). */
  const ofertasDoPeriodo = useMemo(() => {
    const ids = new Set(programas.map(p => p.id))
    const chaves = new Set(d.turmas.filter(t => t.programa_id && ids.has(t.programa_id)).map(t => grupoDoCurso(t.nome).chave))
    if (!chaves.size) programas.forEach(p => chaves.add(grupoDoCurso(p.nome).chave))
    return d.ofertas.filter(o => o.semestre === antigo && chaves.has(grupoDoCurso((o.ava_curso_id && d.nomeAva.get(o.ava_curso_id)) || o.disciplina).chave))
  }, [d, programas, antigo])
  const trocar = (s: string) => (antigo ? s.split(antigo).join(novo) : s)
  const meses = (indice(novo) - indice(antigo)) * 6

  const m = useMutation({
    mutationFn: async () => {
      await supabase.auth.getSession()
      let nTurmas = 0, nMat = 0, nDisc = 0
      const mapaTurmaPeriodo = new Map<string, number>()
      let primeiroPrograma: number | null = null
      for (const p of programas) {
        const { data: orig, error: e0 } = await supabase.from('ac_programas').select('*').eq('id', p.id).single()
        if (e0) throw e0
        const { id: _i, criado_em: _c, sponte_curso_id: _s, ...resto } = orig as Record<string, any>
        const { data: np, error: e1 } = await supabase.from('ac_programas').insert({ ...resto, nome: trocar(orig.nome) }).select('id').single()
        if (e1) throw e1
        if (primeiroPrograma === null) primeiroPrograma = np.id
        const mapaTurma = new Map<number, number>()
        if (turmas || matricula) {
          const { data: ts, error: e2 } = await supabase.from('ac_turmas').select('*').eq('programa_id', p.id)
          if (e2) throw e2
          for (const t of ts ?? []) {
            const { id, criado_em: _c2, sponte_turma_id: _st, ...r } = t as Record<string, any>
            const { data: nt, error: e3 } = await supabase.from('ac_turmas').insert({
              ...r, programa_id: np.id, nome: trocar(t.nome), semestre: t.semestre ? trocar(t.semestre) : novo,
              data_inicio: datas ? somarMeses(t.data_inicio, meses) : null, data_termino: datas ? somarMeses(t.data_termino, meses) : null,
            }).select('id').single()
            if (e3) throw e3
            mapaTurma.set(id, nt.id); if (t.periodo) mapaTurmaPeriodo.set(t.periodo, nt.id); if (turmas) nTurmas++
          }
        }
        if (matricula) {
          const { data: os, error: e4 } = await supabase.from('mat_ofertas').select('*').eq('programa_id', p.id)
          if (e4) throw e4
          for (const o of os ?? []) {
            const { id: _oi, criado_em: _oc, atualizado_em: _oa, slug: _sl, ...r } = o as Record<string, any>
            const { error: e5 } = await supabase.from('mat_ofertas').insert({
              ...r, programa_id: np.id, turma_id: o.turma_id ? mapaTurma.get(o.turma_id) ?? null : null,
              nome: trocar(o.nome), semestre_letivo: o.semestre_letivo ? trocar(o.semestre_letivo) : novo,
              data_inicio: datas ? somarMeses(o.data_inicio, meses) : null, data_termino: datas ? somarMeses(o.data_termino, meses) : null,
              ativo: false, conferido: false, origem: 'manual',
            })
            if (e5) throw e5
            nMat++
          }
        }
      }
      if (disciplinas && primeiroPrograma !== null) {
        const ofs = ofertasDoPeriodo
        for (const o of ofs) {
          const { data: no, error: e6 } = await supabase.from('ac_ofertas').insert({
            ava_curso_id: null, disciplina: o.disciplina, semestre: novo, periodo: o.periodo, nivel: o.nivel,
            programa_id: primeiroPrograma, turma_id: o.periodo ? mapaTurmaPeriodo.get(o.periodo) ?? null : null,
            turno_id: o.turno_id, sala_id: o.sala_id, ativo: o.ativo,
          }).select('id').single()
          if (e6) throw e6
          nDisc++
          if (profs) {
            const ps = d.ofProf.filter(x => x.oferta_id === o.id).map(x => ({ oferta_id: no.id, professor_id: x.professor_id }))
            if (ps.length) { const { error: e7 } = await supabase.from('ac_oferta_professores').insert(ps); if (e7) throw e7 }
          }
        }
      }
      return { nTurmas, nMat, nDisc }
    },
    onSuccess: r => { showSuccess(`Período ${novo} criado: ${programas.length} cadastro(s), ${r.nTurmas} turma(s), ${r.nMat} oferta(s) de matrícula, ${r.nDisc} disciplina(s).`); qc.invalidateQueries({ queryKey: ['academico'] }); onClose() },
    onError: (e: Error) => showError(e.message),
  })

  const Op = ({ v, set, t, d }: { v: boolean; set: (b: boolean) => void; t: string; d: string }) => (
    <label className="flex items-start gap-2 py-1.5 text-sm"><input type="checkbox" className="mt-1" checked={v} onChange={e => set(e.target.checked)} /><span><b>{t}</b><br /><span className="text-xs text-[var(--text-muted)]">{d}</span></span></label>
  )
  return (
    <Modal titulo={`Duplicar período · ${rotulo}`} onClose={onClose}>
      <div className="p-5 pt-3">
        <Rot>Novo semestre</Rot>
        <Inp value={novo} onChange={e => setNovo(e.target.value)} placeholder="2027.2" />
        {!antigo && <p className="mt-2 text-xs text-amber-500">Este período não tem semestre no nome (AAAA.S): não dá para trocar automaticamente.</p>}
        <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">O que copiar</p>
        <label className="flex items-start gap-2 py-1.5 text-sm opacity-70"><input type="checkbox" className="mt-1" checked disabled /><span><b>Cadastro do curso</b><br /><span className="text-xs text-[var(--text-muted)]">Nível, sigla, módulos, requisitos e demais ajustes ({programas.length} cadastro{programas.length > 1 ? 's' : ''}).</span></span></label>
        <Op v={turmas} set={setTurmas} t="Turmas" d="Mesmo nome com o semestre novo, turno e sala. Sem alunos." />
        <Op v={datas} set={setDatas} t="Datas das turmas e ofertas" d={valido ? `Deslocadas ${meses > 0 ? '+' : ''}${meses} meses.` : 'Deslocadas conforme o novo semestre.'} />
        <Op v={matricula} set={setMatricula} t="Oferta de matrícula" d="Valores, parcelas e vencimento. A cópia nasce FECHADA e não conferida, sem link, para a equipe revisar." />
        <Op v={disciplinas} set={setDisciplinas} t={`Disciplinas ofertadas (${ofertasDoPeriodo.length})`} d={ofertasDoPeriodo.length ? `As de ${antigo} deste curso, com período, turno e sala. Nascem sem ligação com o AVA/Moodle (a sala virtual se cria depois).` : `Nenhuma disciplina de ${antigo || 'este semestre'} encontrada para este curso.`} />
        {disciplinas && <div className="ml-6"><Op v={profs} set={setProfs} t="Professores" d="Mantém o professor de cada disciplina." /></div>}
        <p className="mt-3 text-xs text-[var(--text-muted)]">Alunos e matrículas feitas não são copiados.</p>
        <div className="mt-5 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn disabled={!valido || m.isPending} onClick={() => m.mutate()}>{m.isPending && <Loader2 size={14} className="animate-spin" />} Duplicar para {novo || '…'}</Btn></div>
      </div>
    </Modal>
  )
}
