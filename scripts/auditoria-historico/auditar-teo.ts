import { readFileSync } from 'node:fs'
import { itensDeNotas, modelosDeHistorico } from '../../src/components/academico/notasHistorico'
import { montarLinhas, comCursando, comPendentes, separarOptativas, ehOptSem } from '../../src/components/academico/HistoricoEscolar'
import { legadoParaModelos } from '../../src/components/academico/HistoricoAnterior'
import { MATRIZ_TEOLOGIA, acharNaMatriz } from '../../src/utils/historicoDireito'
const D = JSON.parse(readFileSync(process.argv[2] + '/teo_all.json', 'utf8'))
const by = (arr: any[]) => { const m = new Map<number, any[]>(); for (const x of arr) { const l = m.get(x.aluno_id) ?? []; l.push(x); m.set(x.aluno_id, l) } return m }
const mat = by(D.mat), H = by(D.H), M = by(D.M), LG = by(D.LG)
const manual = new Set(D.MAN.filter((x: any) => x.curso === 'teologia').map((x: any) => x.aluno_id))
const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const nome = (s: string | null) => String(s ?? '')
const prob: Record<string, any[]> = {}
const add = (k: string, v: any) => { (prob[k] ??= []).push(v) }
const naoCasam = new Map<string, number>()
let alunos = 0, comModelo = 0
const nMat = new Map<string, number>(); for (const m of MATRIZ_TEOLOGIA) nMat.set(m.nome, (nMat.get(m.nome) ?? 0) + 1)
for (const [k, v] of nMat) if (v > 1) add('matriz com nome repetido', k)
for (const id of new Set<number>(D.mat.map((x: any) => x.aluno_id))) {
  alunos++
  if (manual.has(id)) continue
  const matriculas = (mat.get(id) ?? []).map((m) => ({ ...m, curso: m.nome_curso }))
  const itens = itensDeNotas(H.get(id) ?? [], M.get(id) ?? [], matriculas)
  const leg = legadoParaModelos((LG.get(id) ?? []) as any)
  const modelos = modelosDeHistorico(itens, leg, null, M.get(id) ?? [])
  const g = modelos.get('teologia'); if (!g) continue
  comModelo++
  const dts = matriculas.filter((m: any) => /teologia|\bteo\b/i.test(nome(m.curso) + nome(m.nome_turma))).map((m: any) => m.data_matricula).filter(Boolean).sort(); const ing = dts[0] ? new Date(dts[0]) : null
  const ingPer = ing ? `${ing.getFullYear()}.${ing.getMonth() < 6 ? 1 : 2}` : ''
  const ead = !g.itens.some((i: any) => /pres/i.test(i.aba)) && !matriculas.some((m: any) => /teologia.*pres/i.test(nome(m.nome_turma)) && !/ead/i.test(nome(m.nome_turma)))
  const linhas = separarOptativas(comPendentes(comCursando(montarLinhas(g.itens, 'teologia', ead), g.itens, 'teologia', ead), 'teologia', ead, ingPer), 'teologia')
  const optIncl = linhas.filter((l) => l.opt && l.incluir && /^semin/i.test(l.disciplina)); if (optIncl.length > 6) add('mais de 6 seminários marcados', { id, n: optIncl.length })
  // A: só matriz, sem duplicata
  const cont = new Map<string, number>()
  for (const l of linhas) {
    if (l.opt) continue
    const mm = acharNaMatriz(l.disciplina, l.semestre, MATRIZ_TEOLOGIA)
    if (!mm) { add('(info) linha fora da matriz', { id, d: l.disciplina }); continue }
    cont.set(mm.nome, (cont.get(mm.nome) ?? 0) + 1)
    if (!l.periodo) add(linhas.some((o) => o.periodo) ? 'período em branco (aluno COM outros períodos)' : 'período em branco (aluno sem nenhum período)', { id, d: l.disciplina, sit: l.sit })
    if ((l.sit === 'AP' || l.sit === 'RM') && !l.media.trim()) add('AP/RM sem média', { id, d: l.disciplina })
    if (l.sit === 'A CURSAR' && (l.media.trim())) add('A CURSAR com média', { id, d: l.disciplina, m: l.media })
    if (!l.ch) add('sem C.H.', { id, d: l.disciplina })
  }
  for (const m of MATRIZ_TEOLOGIA) { if (ehOptSem(m.nome)) continue; const c = cont.get(m.nome) ?? 0; if (c !== 1) add(c === 0 ? 'disciplina da matriz ausente' : 'disciplina duplicada', { id, d: m.nome, c }) }
  // C: nota perdida. Cada registro com resultado nas fontes tem de ter a linha da matriz com situação AP/RM/AE/CURS
  const sitDe = new Map<string, string>(); for (const l of linhas) { const mm = acharNaMatriz(l.disciplina, l.semestre, MATRIZ_TEOLOGIA); if (mm) sitDe.set(mm.nome, l.sit) }
  const checa = (orig: string, disc: string, per: number | null, nota: number | null, ap: boolean) => {
    if (!ap) return
    const mm = acharNaMatriz(disc, per, MATRIZ_TEOLOGIA)
    if (!mm) { const kk = `${orig}: ${sa(disc)}`; naoCasam.set(kk, (naoCasam.get(kk) ?? 0) + 1); return }
    const s = sitDe.get(mm.nome)
    if (!s || s === 'A CURSAR') add(`nota perdida (${orig})`, { id, d: disc, matriz: mm.nome, nota })
  }
  const num = (x: any) => { const n = Number(String(x ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null }
  for (const x of (H.get(id) ?? []).filter((r: any) => /teologia|\bteo\b/i.test(nome(r.nome_turma)))) {
    const n = num(x.media); const per = (nome(x.nome_turma).match(/\bP(\d+)\b/i) ?? [])[1]
    checa('sponte', x.disciplina, per ? Number(per) : null, n, /^aprovad/i.test(x.situacao ?? ''))
  }
  for (const x of (LG.get(id) ?? []).filter((r: any) => /teologia|\bteo\b/i.test(nome(r.curso) + ' ' + nome(r.turma)))) if ((x.fonte === 'prime_historico' || x.fonte === 'sponte_historico') && (x.situacao === 'APR' || /^aprovad/i.test(x.situacao ?? '')))
    checa('legado', x.disciplina, x.ciclo && /^\d+$/.test(x.ciclo) ? Number(x.ciclo) : null, num(x.nota), true)
  // nota do Moodle de curso já terminado tem de aparecer (não pode ficar A CURSAR)
  for (const c of M.get(id) ?? []) {
    const mt = String(c.nome ?? '').match(/^TEOLOGIA( EAD| PRES\w*)? - (\d{4}\.\d) - P(\d+) - (.+)$/i)
    if (!mt || c.nota_final == null || String(c.nota_final).trim() === '' || !(c.concluido || (c.fim && new Date(c.fim).getTime() < Date.now()))) continue
    const mm = acharNaMatriz(mt[4], Number(mt[3]), MATRIZ_TEOLOGIA); if (!mm) { const kk = `moodle curso terminado: ${sa(mt[4])}`; naoCasam.set(kk, (naoCasam.get(kk) ?? 0) + 1); continue }
    const s = sitDe.get(mm.nome); if (!s || s === 'A CURSAR' || s === 'CURS') add('nota do Moodle perdida (curso terminado)', { id, d: mt[4], nota: c.nota_final, sit: s })
  }
  for (const c of M.get(id) ?? []) if (/^semin[aá]rio vocacional/i.test(c.nome) && (num(c.nota_final) ?? 0) >= 7 && (c.concluido || Number(c.progresso) >= 100)) checa('moodle seminário', c.nome, null, num(c.nota_final), true)
}
console.log(`alunos de Direito: ${alunos} (com histórico conferido à mão, pulados: ${[...manual].length}); com modelo: ${comModelo}`)
for (const [k, v] of Object.entries(prob).sort()) { console.log(`\n## ${k}: ${v.length} ocorrências, ${new Set(v.map((x: any) => x.id)).size} alunos`); console.log(JSON.stringify(v.slice(0, 4))) }
console.log('\n## notas de fontes cujo NOME não casa com nenhuma disciplina do modelo (top 40)')
console.log([...naoCasam].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `${n}  ${k}`).join('\n'))
console.log('total nomes sem casamento', naoCasam.size, 'ocorrências', [...naoCasam.values()].reduce((a, b) => a + b, 0))
