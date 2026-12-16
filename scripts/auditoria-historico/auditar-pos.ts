import { readFileSync } from 'node:fs'
import { itensDeNotas, modelosDeHistorico } from '../../src/components/academico/notasHistorico'
import { montarLinhasPos } from '../../src/components/academico/HistoricoEscolar'
import { MATRIZES_POS, acharNaMatrizPos, normNomePos, siglaPosDoCurso } from '../../src/utils/historicoPos'
const D = JSON.parse(readFileSync(process.argv[2] + '/pos_all.json', 'utf8'))
const by = (arr: any[]) => { const m = new Map<number, any[]>(); for (const x of arr) { const l = m.get(x.aluno_id) ?? []; l.push(x); m.set(x.aluno_id, l) } return m }
const mat = by(D.mat), H = by(D.H), M = by(D.M)
const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const prob: Record<string, any[]> = {}; const add = (k: string, v: any) => { (prob[k] ??= []).push(v) }
const naoCasam = new Map<string, number>(); const porCurso: Record<string, number> = {}
for (const id of new Set<number>(D.mat.map((x: any) => x.aluno_id))) {
  const matriculas = (mat.get(id) ?? []).map((m) => ({ ...m, curso: m.nome_curso }))
  const itens = itensDeNotas(H.get(id) ?? [], M.get(id) ?? [], matriculas)
  const modelos = modelosDeHistorico(itens, [], null, M.get(id) ?? [])
  for (const [k, g] of modelos) {
    if (g.modelo.tipo !== 'pos') continue
    const sigla = g.modelo.sigla; porCurso[k] = (porCurso[k] ?? 0) + 1
    const linhas = montarLinhasPos(g.itens, sigla)
    const cont = new Map<string, number>(); for (const l of linhas) cont.set(l.disciplina, (cont.get(l.disciplina) ?? 0) + 1)
    for (const [d, c] of cont) if (c > 1) add('disciplina duplicada', { id, d })
    for (const l of linhas) { if (l.sit === 'AP' && !l.media.trim()) add('AP sem média', { id, d: l.disciplina }); if (sigla && !l.docente) add('sem docente', { id, d: l.disciplina }) }
    // nota perdida: disciplina da matriz com registro aprovado/terminado em alguma fonte e sem linha incluída
    const incl = new Set(linhas.filter((l) => l.incluir).map((l) => l.disciplina))
    for (const it of g.itens) for (const l of it.linhas) {
      if (!sigla) { if (/^aprovad/i.test(l.situacao ?? '') && !/introdu[cç][aã]o ao ead/i.test(l.disciplina) && !linhas.some((x) => x.incluir && normNomePos(x.disciplina) === normNomePos(l.disciplina))) add('aprovada perdida (genérica)', { id, k, d: l.disciplina }); continue }
      const mm = acharNaMatrizPos(sigla, l.disciplina)
      if (!mm) { if (!/introdu[cç][aã]o ao ead/i.test(l.disciplina)) { const kk = `${sigla}: ${sa(l.disciplina)}`; naoCasam.set(kk, (naoCasam.get(kk) ?? 0) + 1) } continue }
      if ((/^aprovad/i.test(l.situacao ?? '') || (l.moodle && Number(String(l.media ?? '').replace(',', '.')) >= 7 && /100%|conclu/i.test(l.situacao ?? ''))) && !incl.has(mm.nome)) add('aprovada perdida', { id, d: l.disciplina, mat: mm.nome })
    }
    // C.R.A coerente
    if (process.env.AMOSTRA && k === process.env.AMOSTRA && linhas.length >= 4 && (porCurso[k] ?? 0) % 300 === 1) console.log(k, id, JSON.stringify(linhas.map((l) => `${l.semestre}|${l.disciplina}|${l.media}|${l.sit}|${l.incluir}`)))
    if (!linhas.length) {
      add('modelo sem nenhuma disciplina', { id, sigla })
      const comNota = g.itens.flatMap((it) => it.linhas.filter((l) => (!sigla || acharNaMatrizPos(sigla, l.disciplina)) && ((l.media ?? '').trim() || /aprovad|reprovad/i.test(l.situacao ?? '')))).map((l) => `${l.disciplina}|${l.media}|${l.situacao}`)
      if (comNota.length) add('vazio mas com nota/situação na fonte', { id, sigla, comNota: comNota.slice(0, 3) })
    }
  }
}
console.log('alunos por modelo', porCurso)
for (const [k, v] of Object.entries(prob)) console.log(`\n## ${k}: ${v.length} ocorrências, ${new Set(v.map((x) => x.id)).size} alunos\n${JSON.stringify(v.slice(0, 8))}`)
console.log('\n## nomes de fontes que não casam com a matriz (top 40)')
for (const [k, v] of [...naoCasam].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(v, k)
