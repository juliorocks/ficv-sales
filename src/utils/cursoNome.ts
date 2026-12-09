// Reconhecimento do curso/período a partir do nome da turma ou do curso do Moodle (prontuário e gestão do AVA).
/** Separa "TEOLOGIA EAD - 2026.2 - P4 - Disciplina" em curso / semestre / aba (período) / resto. Pós: "PÓS EAD - POSECC/T7 - 02 Disciplina". */
export function parteNome(nome: string): { curso: string; semestre: string | null; aba: string; resto: string } {
  const n = (nome ?? '').replace(/\s+/g, ' ').trim()
  const a = n.match(/^(.*?)\s*-\s*(\d{4}\.\d)\s*-\s*(P\d+(?:\/P\d+)*|Modular|Ciclo\s*\w+)\s*(?:-\s*(.*))?$/i)
  if (a) return { curso: a[1].trim(), semestre: a[2], aba: a[3].includes('/') ? 'Vários períodos' : /^p\d+$/i.test(a[3]) ? a[3].toUpperCase() : a[3].replace(/^./, (c) => c.toUpperCase()), resto: a[4]?.trim() ?? '' }
  const b = n.match(/^(P[ÓO]S EAD\s*-\s*[A-Z]+)\s*\/\s*(T\d+|REP)\s*-\s*(.*)$/i)
  if (b) return { curso: `Pós · ${b[1].replace(/^P[ÓO]S EAD\s*-\s*/i, '').replace(/^POS/i, '').toUpperCase()}`, semestre: null, aba: b[2].toUpperCase() === 'REP' ? 'Reposição' : b[2].toUpperCase(), resto: b[3].trim() }
  const c = n.match(/^P[ÓO]S EAD\s*-\s*([A-Z]+?)\s+(\d{4})\s*-\s*(REPOSI[ÇC][ÃA]O)$/i)
  if (c) return { curso: `Pós · ${c[1].replace(/^POS/i, '').toUpperCase()}`, semestre: null, aba: 'Reposição', resto: '' }
  const e = n.match(/^P[ÓO]S EAD\s*-\s*(\d{4}\.\d)\s*-\s*([A-Z]+)\/(T\d+)(?:\s*-\s*(.*))?$/i)
  if (e) return { curso: `Pós · ${e[2].replace(/^POS/i, '').toUpperCase()}`, semestre: e[1], aba: e[3].toUpperCase(), resto: e[4]?.trim() ?? '' }
  const f = n.match(/^P[óo]s\s+([A-Za-z]+)\s*(?:-\s*)?(\d{4}|Reposi[çc][ãa]o)$/i)
  if (f) return { curso: `Pós · ${f[1].toUpperCase()}`, semestre: null, aba: /^\d{4}$/.test(f[2]) ? f[2] : 'Reposição', resto: '' }
  return { curso: n, semestre: null, aba: 'Geral', resto: '' }
}
export const ordemAba = (a: string) => { const m = a.match(/^P(\d+)$/); if (m) return Number(m[1]); const t = a.match(/^T(\d+)$/); if (t) return Number(t[1]); if (/^\d{4}\.\d$/.test(a)) return 40 + (Number(a.slice(0, 4)) - 2000) / 10; if (/^20\d\d$/.test(a)) return 50 + (Number(a) - 2000) / 100; return a === 'Geral' ? 0 : 100 }

const ALIAS: Record<string, string> = { 'teologia-pres': 'teologia-presencial', djireito: 'direito' }
const NOME_ALIAS: Record<string, string> = { 'teologia-presencial': 'Teologia Presencial', direito: 'Direito' }
export const NOMES_POS: Record<string, string> = { ECC: 'Pós em Educação Cristã Clássica', LC: 'Pós em Liderança Cristã', MIS: 'Pós em Missiologia Urbana', TNT: 'Pós em Teologia Bíblica e Exegética do NT' }

const norm1 = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const grupoBase = norm1

/** Curso (card) a que uma disciplina do AVA pertence, a partir do nome completo do curso no Moodle. */
export function grupoDoCurso(nome: string): { chave: string; nome: string; aba: string; semestre: string | null } {
  const t = parteNome(nome)
  if (t.aba !== 'Geral') {
    const cursoBruto = t.curso.trim()
    if (/^ead$/i.test(cursoBruto)) return { chave: 'teologia-ead', nome: 'Teologia EAD', aba: t.aba, semestre: t.semestre }
    const pos = cursoBruto.match(/^Pós · (.+)$/)
    if (pos) return { chave: `pos-${pos[1].toLowerCase()}`, nome: NOMES_POS[pos[1]] ?? `Pós · ${pos[1]}`, aba: t.aba, semestre: t.semestre }
    const chave = cursoBruto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const bonito = cursoBruto.toLowerCase().replace(/(^|\s)(\S)/g, (_, e, c) => e + c.toUpperCase()).replace(/\bEad\b/, 'EAD')
    return { chave: ALIAS[chave] ?? chave, nome: NOME_ALIAS[ALIAS[chave] ?? chave] ?? bonito, aba: t.aba, semestre: t.semestre }
  }
  const nomeLimpo = (nome ?? '').replace(/\s+/g, ' ').trim()
  const posTermo = nomeLimpo.match(/^P[ÓO]S EAD\s*-\s*POS([A-Z]+)\/(T\d+)$/i)
  if (posTermo) { const sigla = posTermo[1].toUpperCase(); return { chave: `pos-${sigla.toLowerCase()}`, nome: NOMES_POS[sigla] ?? `Pós · ${sigla}`, aba: posTermo[2].toUpperCase(), semestre: null } }
  const curso1 = nomeLimpo.match(/^(?:Bacharelado Em )?(Direito|Teologia Ead|Teologia Pres(?:encial)?|Psicologia)\b.*?(\d{4}\.\d)/i)
  if (curso1) { const k = norm1(curso1[1]); const chave = k.startsWith('teologia-pres') ? 'teologia-presencial' : k === 'teologia-ead' ? 'teologia-ead' : k; return { chave, nome: chave === 'teologia-presencial' ? 'Teologia Presencial' : chave === 'teologia-ead' ? 'Teologia EAD' : chave === 'direito' ? 'Direito' : 'Psicologia', aba: 'Geral', semestre: curso1[2] } }
  const simples = nomeLimpo.match(/^(TEOLOGIA EAD|TEOLOGIA PRESENCIAL|DIREITO)\s*-\s*(\d{4}\.\d)\s*-\s*(.*)$/i)
  if (simples) { const k = simples[1].toUpperCase(); return { chave: k.toLowerCase().replace(/ /g, '-'), nome: k === 'DIREITO' ? 'Direito' : k === 'TEOLOGIA EAD' ? 'Teologia EAD' : 'Teologia Presencial', aba: 'Geral', semestre: simples[2] } }
  const posSolta = nomeLimpo.match(/^P[ÓO]S EAD\s*-\s*(?:(\d{4}\.\d)\s*-\s*([A-Z]{2,6})|POS([A-Z]{2,6})\s*-\s*(\d{4}\.\d))(?:\s*-|$)/i)
  if (posSolta) { const sigla = (posSolta[2] ?? posSolta[3]).toUpperCase(); return { chave: `pos-${sigla.toLowerCase()}`, nome: NOMES_POS[sigla] ?? `Pós · ${sigla}`, aba: 'Geral', semestre: posSolta[1] ?? posSolta[4] } }
  const legado = nomeLimpo.match(/^(\d{4}\.\d)(?:-\d)?\s*-\s*(P\d)\s*-/i)
  if (legado) return { chave: 'teologia-ead', nome: 'Teologia EAD', aba: legado[2].toUpperCase(), semestre: legado[1] }
  if (/^EBCV\b/i.test(nomeLimpo)) return { chave: 'ebcv', nome: 'EBCV', aba: 'Geral', semestre: nomeLimpo.match(/(\d{4}\.\d)/)?.[1] ?? null }
  if (/^FICV\b/i.test(nomeLimpo)) return { chave: 'ficv-turmas', nome: 'FICV · turmas', aba: 'Geral', semestre: null }
  if (/semin[áa]rio vocacional|curso livre/i.test(nome)) return { chave: 'seminarios', nome: 'Seminários e cursos livres', aba: 'Geral', semestre: null }
  return { chave: 'outros', nome: 'Outros e legado', aba: 'Geral', semestre: nome.match(/^(\d{4}\.\d)/)?.[1] ?? null }
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Chaves candidatas (as de `grupoDoCurso`) para o nome do curso como vem do Sponte ("Bacharelado Em Teologia - Ead", "Pós Graduação Em Liderança Cristã"). */
export function chavesDoCursoSponte(nome: string): string[] {
  const t = semAcento(nome)
  if (/\bpos\b/.test(t)) {
    const achadas: string[] = []
    for (const [sigla, n] of Object.entries(NOMES_POS)) if (t.includes(semAcento(n.replace(/^Pós em /, '')).slice(0, 12))) achadas.push(`pos-${sigla.toLowerCase()}`)
    if (t.includes('missiologia')) achadas.push('pos-mu')
    return achadas
  }
  if (t.includes('direito')) return ['direito']
  if (t.includes('psicologia')) return ['psicologia']
  if (t.includes('teologia')) return /presencial|\bpres\b/.test(t) ? ['teologia-presencial'] : ['teologia-ead']
  return []
}
