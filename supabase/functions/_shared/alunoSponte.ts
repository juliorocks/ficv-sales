// Dados do Sponte de UM aluno (AlunoID) — usados pelo Portal do Aluno (aluno-portal)
// e pelo Tutor Virtual (tutor-virtual), pra que os dois mostrem exatamente o mesmo.
import { brDate, brNum, raDoContrato, raValido, records, retorno, sponteCall } from "./sponte.ts";
import { pg } from "./db.ts";

const n = (v?: string) => (v && v.trim() !== "" ? v.trim() : null);

// Financeiro no Portal do Aluno / Tutor Virtual: só parcelas com vencimento a partir desta data
// (decisão do usuário 28/09/2026 — o histórico anterior do Sponte não é mostrado nem cobrado).
export const FINANCEIRO_DESDE = "2026-02-01";
export const REMATRICULA_DESDE = "2026-01-01";
const noPeriodo = (vencimento: string | null) => !vencimento || vencimento >= FINANCEIRO_DESDE;

// O Sponte cria um "curso" por ciclo de entrada: "Bacharelado Em Teologia - Ead (Teologia Ead 2026.1)",
// "Teologia - EAD - 2024.2"… — é tudo o mesmo curso, só muda o período. Nome-base = sem o "(ciclo)" e sem
// o "- 2024.2" do fim. Cursos com a mesma chave (sem acento/pontuação/ano e sem o "Bacharelado Em" inicial,
// que os cadastros antigos não têm) são juntados; o nome exibido é o mais completo do grupo.
const cursoLimpo = (nome: string) => nome.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s*-\s*\d{4}(\.\d)?\s*$/, "").replace(/\s+/g, " ").trim();
const cursoChave = (nome: string) => cursoLimpo(nome).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/^bacharelado em\s+/, "").replace(/\b(19|20)\d{2}(\.\d)?\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
export function comCursoBase<T extends { curso: string | null; data_matricula: string | null }>(ms: T[]): (T & { curso_base: string | null })[] {
    const nomes = new Map<string, string>(); // chave → nome mais completo (empate: matrícula mais recente)
    for (const m of [...ms].sort((a, b) => String(b.data_matricula).localeCompare(String(a.data_matricula)))) {
        if (!m.curso) continue;
        const k = cursoChave(m.curso), nome = cursoLimpo(m.curso);
        if (k && nome.length > (nomes.get(k)?.length ?? 0)) nomes.set(k, nome);
    }
    return ms.map((m) => ({ ...m, curso_base: m.curso ? (nomes.get(cursoChave(m.curso)) ?? cursoLimpo(m.curso)) : null }));
}

// Parcela Pendente de contrato Cancelado (caso Salatiel, 2026-11-12): o Sponte tira a matrícula da tela mas a
// API segue devolvendo "Pendente". Categoria "Matrícula Pós-TS" e turma "PÓS EAD - POSTS - 2026.2" dividem o
// código (TS). Cancelado com esse código e nenhum contrato ativo com ele = não é dívida. Mesma regra do gatilho
// `parcela_contrato_cancelado` do banco (migration 20261112100000): mudou uma, muda a outra.
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const codigoCategoria = (c: string | null) => c ? semAcento(c).match(/POS-([A-Z0-9]+)/)?.[1] ?? null : null;
const codigoTurma = (t: string | null) => t ? semAcento(t).match(/(?:^|[^A-Z0-9])POS([A-Z0-9]+)/)?.[1] ?? null : null;
export function parcelaDeContratoCancelado(p: { categoria: string | null; situacao: string | null }, matriculas: { turma: string | null; situacao: string | null }[]): boolean {
    if (!/pendente/i.test(p.situacao ?? "")) return false;
    const cod = codigoCategoria(p.categoria);
    if (!cod) return false;
    const doCodigo = matriculas.filter((m) => codigoTurma(m.turma) === cod);
    return doCodigo.some((m) => /cancel/i.test(m.situacao ?? "")) && !doCodigo.some((m) => !/cancel/i.test(m.situacao ?? ""));
}

// Baixa feita por sistema externo (Super Live → QuitarParcelas): o Sponte considera a parcela paga, mas GetParcelas
// segue devolvendo "Pendente". A Super Live avisa a baixa em `sponte_baixas_externas` (função sponte-baixa) e aqui a
// parcela passa a Quitada. O espelho do banco faz o mesmo por gatilho. Falha na consulta não derruba o Portal.
async function aplicarBaixasExternas(parcelas: { conta_receber_id: number; numero_parcela: number; situacao: string | null; valor: number; valor_pago: number | null; data_pagamento: string | null }[]) {
    const abertas = parcelas.filter((p) => /pendente/i.test(p.situacao ?? ""));
    if (abertas.length === 0) return;
    try {
        const { data } = await pg().from("sponte_baixas_externas").select("conta_receber_id, numero_parcela, valor, pago_em")
            .in("conta_receber_id", [...new Set(abertas.map((p) => p.conta_receber_id))]);
        for (const b of data ?? []) {
            const p = abertas.find((x) => x.conta_receber_id === Number(b.conta_receber_id) && String(x.numero_parcela) === String(b.numero_parcela));
            if (!p) continue;
            p.situacao = "Quitada";
            p.valor_pago = Number(b.valor) || p.valor;
            p.data_pagamento = p.data_pagamento ?? b.pago_em ?? null;
        }
    } catch (e) { console.error("aplicarBaixasExternas:", (e as Error).message); }
}

export async function alunoOverview(A: number) {
    const [xa, xm, xp] = await Promise.all([
        sponteCall("GetAlunos", { sParametrosBusca: `AlunoID=${A}` }),
        sponteCall("GetMatriculas", { sParametrosBusca: `AlunoID=${A}` }),
        sponteCall("GetParcelas", { sParametrosBusca: `AlunoID=${A}` }),
    ]);
    const a = records(xa, "wsAluno").find((r) => Number(r.AlunoID) === A) ?? {};
    const matriculas = comCursoBase(records(xm, "wsMatricula").filter((r) => r.ContratoID && r.ContratoID !== "0").map((r) => ({
        contrato_id: Number(r.ContratoID), curso: n(r.NomeCurso), turma: n(r.NomeTurma), turma_id: Number(r.TurmaID) || null,
        situacao: n(r.Situacao), data_matricula: brDate(r.DataMatricula), data_inicio: brDate(r.DataInicio), data_termino: brDate(r.DataTermino),
        numero_contrato: n(r.NumeroContrato),
    }))).sort((x, y) => String(y.data_matricula).localeCompare(String(x.data_matricula)));
    // 05/10, achado ao vivo (print real de um colega testando o próprio portal — "estou devendo
    // horrores mas as pós foram canceladas"): matrícula Cancelada no Sponte NÃO apaga as
    // parcelas dela — elas continuam existindo em GetParcelas, só que com SituacaoParcela =
    // "Cancelada" (confirmado com dado real: AlunoID 6668, 2 matrículas Pós canceladas, TODAS
    // as parcelas delas vêm "Cancelada"). isPaid() do front só reconhece quit/pag/baix — uma
    // parcela Cancelada não batia em nenhum, então entrava como dívida real (inclusive "em
    // atraso" se a data já tinha passado) pro aluno ver. Mesmo vale para "Renegociada" (2026-11-11,
    // caso Claudia Mews Ebert): a dívida virou uma parcela de "Acordo Financeiro" e as originais ficam
    // Renegociada, sem pagamento. Filtra aqui, na camada compartilhada
    // (Portal E Tutor Virtual), pra nunca mostrar cobrança de uma matrícula que não existe mais.
    const todas = records(xp, "wsParcela").filter((r) => r.ContaReceberID && r.ContaReceberID !== "0" && !/cancelad|renegoci/i.test(r.SituacaoParcela ?? "")).map((r) => ({
        conta_receber_id: Number(r.ContaReceberID), numero_parcela: Number(r.NumeroParcela) || 0,
        vencimento: brDate(r.Vencimento), valor: brNum(r.ValorParcela), valor_pago: brNum(r.ValorPago) || null,
        data_pagamento: brDate(r.DataPagamento), situacao: n(r.SituacaoParcela), forma: n(r.FormaCobranca),
        categoria: n(r.Categoria), bolsa: n(r.BolsaAssociada),
    }));
    await aplicarBaixasExternas(todas);
    const parcelas = todas.filter((p) => noPeriodo(p.vencimento)).sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)));
    const contratoRelevante = matriculas.find((m) => /vigente/i.test(m.situacao ?? "")) ?? matriculas[0];
    const ra = raValido(a.RA) ?? raDoContrato(contratoRelevante?.numero_contrato);
    const parcelasVisiveis = parcelas.filter((p) => !parcelaDeContratoCancelado(p, matriculas));
    // Rematrícula (2026-12-17): adimplência olha desde 2025, além da janela mostrada no Portal.
    const hojeIso = new Date().toISOString().slice(0, 10);
    const rematriculaPendencias = todas.filter((p) => p.vencimento && p.vencimento >= REMATRICULA_DESDE && p.vencimento < hojeIso
        && !/quit|pag|baix/i.test(p.situacao ?? "") && !p.data_pagamento && !parcelaDeContratoCancelado(p, matriculas)).length;
    return {
        raw: a,
        aluno: {
            nome: n(a.Nome), ra, email: n(a.Email), celular: n(a.Celular), situacao: n(a.Situacao),
            turma_atual: n(a.TurmaAtual), inadimplente: /sim|true|^1$/i.test(a.Inadimplente ?? ""),
            // Declaração de Matrícula (01/10): precisa da data de nascimento, que mais nada do
            // portal usava até agora.
            data_nascimento: brDate(a.DataNascimento),
            rematricula_pendencias: rematriculaPendencias,
        },
        matriculas, parcelas: parcelasVisiveis,
    };
}

type Avaliacao = { nome: string; nota: string };
type Disciplina = {
    disciplina: string; modulo: number | null; notas: string[]; media: string | null; faltas: string | null; situacao: string | null;
    // 01/10: achado ao vivo com os prints que o usuário trouxe (Sponte "Lançamento de notas" +
    // Moodle) — ver avaliacoesPorDisciplina() logo abaixo pra entender por que só turma
    // presencial preenche isto.
    avaliacoes: Avaliacao[] | null;
    exame_final: string | null;
};

// NotaAposRec vem "0" (não vazio) quando NÃO houve recuperação — só vale se Recuperacao foi lançada.
// Antes o "0" ganhava da Nota real (ex.: Nota1=85,0 aparecia como sem nota).
const notaDe = (r: Record<string, string>, i: number) => {
    const apos = n(r[`NotaAposRec${i}`]);
    return n(r[`Recuperacao${i}`]) && apos && brNum(apos) > 0 ? apos : n(r[`Nota${i}`]);
};
// O Sponte lança nota em escala diferente conforme o curso/turma (achado ao vivo 29/09: turma
// presencial vinha 0–100 — "85,0" —, turma EAD já vinha 0–10 — "5,9"). Nota válida em 0–10 NUNCA
// passa de 10 — qualquer valor MAIOR só pode estar na escala 0–100, então normaliza dividindo por
// 10, sem precisar saber de antemão qual curso usa qual escala.
function escala10(v: string | null): string | null {
    if (!v) return v;
    const num = brNum(v);
    if (!num && v.trim() !== "0" && !/^0([.,]0*)?$/.test(v.trim())) return v; // não parseou — devolve cru
    const ajustado = num > 10 ? num / 10 : num;
    return ajustado.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
// GetNotaParcial — descoberto ao vivo 01/10 (o usuário trouxe o print do Sponte "Lançamento de
// notas", com colunas AV1/AV2/Média prevista, pra comparar com o Moodle). O GetBoletim normal só
// devolve a nota JÁ CONSOLIDADA (Nota1 = a média de AV1+AV2, sem abrir os dois valores) — é por
// isso que turma presencial sempre aparecia com "uma nota só" aqui, mesmo tendo lançamento em
// duas partes lá no painel do professor. Esta chamada traz o detalhe por avaliação (AV1, AV2…,
// cada uma com o nome que o próprio Sponte usa) — mas só existe pra quem usa esse sistema de
// "Avaliação Parcial": testado ao vivo com turma EAD real (mesma disciplina do print do Moodle)
// e não veio nada — EAD não lança por aqui, o detalhe por avaliação do EAD mora só dentro do
// Moodle (integração ainda não está no ar, ver Gestão > Integrações).
// Pegadinha de parâmetro (achada testando, não documentada): sParametrosBusca PRECISA ir
// presente mesmo vazio, e SEM DisciplinaID — com DisciplinaID=0 a API devolve erro "02"; só
// manda numa disciplina específica (DisciplinaID=X) se quiser UMA; vazio devolve TODAS as
// disciplinas da turma de uma vez, uma chamada só (sem precisar de N chamadas por disciplina).
async function avaliacoesPorDisciplina(A: number, turma: number): Promise<Map<number, { nome: string; avaliacoes: Avaliacao[] }>> {
    const map = new Map<number, { nome: string; avaliacoes: Avaliacao[] }>();
    let x: string;
    try {
        x = await sponteCall("GetNotaParcial", { nCursoID: 0, nTurmaID: turma, nAlunoID: A, sParametrosBusca: "" });
    } catch {
        return map; // melhor mostrar só a média (como sempre foi) do que quebrar o boletim inteiro
    }
    for (const bloco of x.matchAll(/<wsDisciplinasNotasParciais>([\s\S]*?)<\/wsDisciplinasNotasParciais>/g)) {
        const discId = Number((bloco[1].match(/<DisciplinaID>([^<]*)</) ?? [])[1]);
        if (!discId) continue;
        const avaliacoes = [...bloco[1].matchAll(/<wsNotaParcial>([\s\S]*?)<\/wsNotaParcial>/g)].map((a) => ({
            nome: (a[1].match(/<NomeAvaliacao>([^<]*)</) ?? [])[1] ?? "",
            nota: escala10((a[1].match(/<Nota>([^<]*)</) ?? [])[1] ?? null) ?? "",
        })).filter((a) => a.nome && a.nota);
        const nomeDisc = (bloco[1].match(/<NomeDisciplina>([^<]*)</) ?? [])[1] ?? "";
        if (avaliacoes.length) map.set(discId, { nome: nomeDisc, avaliacoes });
    }
    return map;
}

async function boletimDaTurma(A: number, turma: number): Promise<Disciplina[]> {
    const [xb, porDisciplina] = await Promise.all([
        sponteCall("GetBoletim", { nAlunoID: A, nTurmaID: turma, nDisciplinaID: 0, nModulo: 0 }),
        avaliacoesPorDisciplina(A, turma),
    ]);
    // GetBoletim só lista disciplina que já tem nota consolidada; turma Modular com AV1 lançada
    // em várias disciplinas (ex.: aluno 9740, turma 1406) mostrava uma só. Acrescenta as que
    // só existem no detalhe por avaliação (GetNotaParcial).
    const boletim = records(xb, "NotasBoletim");
    const jaVeio = new Set(boletim.map((r) => Number(r.DisciplinaID)));
    const extras: Disciplina[] = [...porDisciplina.entries()].filter(([id]) => !jaVeio.has(id)).map(([, d]) => ({
        disciplina: d.nome, modulo: null, notas: [], media: null, faltas: null, situacao: null,
        avaliacoes: d.avaliacoes, exame_final: null,
    }));
    const vistos = new Set<string>();
    const unicos = boletim.filter((r) => { const k = [r.DisciplinaID, r.Disciplina, r.Modulo, r.Nota1, r.Nota2, r.Media, r.MediaFinal, r.TotalFaltas].join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
    return [...unicos.map((r) => {
        const notasRaw = [1, 2, 3, 4].map((i) => notaDe(r, i)).filter((v): v is string => !!v);
        // o Sponte da FICV não preenche Media/MediaFinal — com uma nota só, ela é o resultado
        const mediaRaw = n(r.MediaFinal) ?? n(r.Media) ?? (notasRaw.length === 1 ? notasRaw[0] : null);
        // Exame Final: campo próprio (ExameFinal), separado de Nota1-4 — só existe de verdade
        // quando a disciplina tem exame (TemExame) e a nota já foi lançada (>0); "0,0" com
        // TemExame=Sim é só "ainda não fez", não é zero de verdade.
        const exameRaw = /^sim$/i.test(r.TemExame ?? "") ? escala10(n(r.ExameFinal)) : null;
        const avs = porDisciplina.get(Number(r.DisciplinaID))?.avaliacoes ?? [];
        // Disciplina ainda cursando: o boletim guarda só a AV1 (com peso de metade) e ignora a AV2 já lançada
        // (2026-11-27, Prática Jurídica II: AV1 10,0 + AV2 5,5 aparecia 5,0, o Sponte mostra 7,75).
        // Com substitutiva ou disciplina já fechada, vale o consolidado do Sponte.
        const soAv = avs.filter((a) => /^av\s*\d/i.test(a.nome));
        let notas = notasRaw.map((v) => escala10(v)!);
        let media = escala10(mediaRaw);
        if (/cursando/i.test(n(r.SituacaoDidatica) ?? "") && notasRaw.length === 1 && soAv.length >= 2 && soAv.length === avs.length) {
            const m = soAv.reduce((s, a) => s + brNum(a.nota), 0) / soAv.length;
            media = m.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
            notas = [media];
        }
        // Turma Modular: o Sponte devolve Media/MediaFinal dividida por 5 (Nota1 10,0 com AV1 10 e AV2 10 vira 2,0) e marca
        // Reprovado (2026-12-29, Monik, turma 1406). Com 1 nota consolidada que bate com a média das AV, vale a nota.
        if (notasRaw.length === 1 && soAv.length >= 2 && soAv.length === avs.length && !exameRaw) {
            const mAv = soAv.reduce((t, a) => t + brNum(a.nota), 0) / soAv.length;
            const n1 = brNum(escala10(notasRaw[0])!);
            if (Math.abs(mAv - n1) <= 0.06 && media && brNum(media) < n1 - 0.06) media = escala10(notasRaw[0]);
        }
        // nota 0,00 sem nenhuma avaliação lançada = disciplina ainda sem nota, não zero de verdade
        const semLancamento = !avs.length && notasRaw.length >= 1 && notasRaw.every((v) => brNum(v) === 0) && !(exameRaw && brNum(exameRaw) > 0);
        if (semLancamento) { notas = []; media = null; }
        return {
            disciplina: r.Disciplina, modulo: Number(r.Modulo) || null,
            notas, media,
            faltas: n(r.TotalFaltas), situacao: n(r.SituacaoDidatica),
            avaliacoes: porDisciplina.get(Number(r.DisciplinaID))?.avaliacoes ?? null,
            exame_final: exameRaw && brNum(exameRaw) > 0 ? exameRaw : null,
        };
    }), ...extras];
}

/** Boletim de uma turma — só se a turma for de uma matrícula do próprio aluno. */
export async function alunoBoletim(A: number, turma: number): Promise<Disciplina[] | null> {
    return (await alunoBoletins(A, [turma]))?.[0]?.disciplinas ?? null;
}

/** Boletins de várias turmas de uma vez (os períodos de um mesmo curso). Só turmas do próprio aluno;
 *  null se nenhuma for. Uma consulta de matrículas + os boletins em paralelo.
 *  `turma` (NomeTurma, ex.: "Teologia EAD - 2025.2 - P3") vai junto — o aluno-portal usa pra
 *  achar o período certo no Moodle quando o Sponte não tem NENHUMA disciplina lançada ali
 *  (ver moodleDisciplinasDoPeriodo em _shared/alunoMoodle.ts). */
export async function alunoBoletins(A: number, turmas: number[]): Promise<{ turma_id: number; turma: string | null; disciplinas: Disciplina[] }[] | null> {
    const xm = await sponteCall("GetMatriculas", { sParametrosBusca: `AlunoID=${A}` });
    const minhas = new Set<number>();
    const nomes = new Map<number, string>();
    for (const r of records(xm, "wsMatricula")) {
        const tid = Number(r.TurmaID);
        if (!tid) continue;
        minhas.add(tid);
        if (n(r.NomeTurma)) nomes.set(tid, n(r.NomeTurma)!);
    }
    const ids = [...new Set(turmas)].filter((t) => minhas.has(t));
    if (!ids.length) return null;
    return await Promise.all(ids.map(async (t) => ({ turma_id: t, turma: nomes.get(t) ?? null, disciplinas: await boletimDaTurma(A, t) })));
}

/** Foto do aluno (a do app do Sponte) como data URL, ou null se não tiver. Só ~7% dos alunos têm foto lá.
 *  Só aceita JPEG/PNG em base64 válido — o valor vai direto pra um <img src>. */
export async function alunoFoto(A: number): Promise<string | null> {
    const x = await sponteCall("GetImageApp", { nAlunoID: A, nResponsavelID: 0 });
    const b64 = ((x.match(/<Foto>([^<]*)<\/Foto>/) ?? [])[1] ?? "").replace(/\s+/g, "");
    if (b64.length < 100 || b64.length > 6_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
    const mime = b64.startsWith("/9j/") ? "image/jpeg" : b64.startsWith("iVBOR") ? "image/png" : null;
    return mime ? `data:${mime};base64,${b64}` : null;
}

/** Link Sponte Pay ou linha digitável de uma parcela do próprio aluno. */
export async function alunoPagamento(A: number, conta: number, parc: number):
    Promise<{ notFound?: true; link?: string; linha_digitavel?: string; indisponivel?: true; motivo?: string }> {
    const xp = await sponteCall("GetParcelas", { sParametrosBusca: `AlunoID=${A}` });
    // só parcela do próprio aluno E dentro do período exibido no portal
    if (!records(xp, "wsParcela").some((r) => Number(r.ContaReceberID) === conta && Number(r.NumeroParcela) === parc
        && noPeriodo(brDate(r.Vencimento)))) return { notFound: true };
    const xl = await sponteCall("GetLinkPagamentoSpontePay", { nContaReceberID: conta, nNumeroParcela: parc });
    const link = (xl.match(/https?:\/\/[^<\s"]+/g) ?? []).find((u) => !/sponteeducacional\.net\.br\/?$|w3\.org|microsoft|xmlsoap|api\.sponteeducacional/i.test(u));
    if (link) return { link: link.replace(/&amp;/g, "&") };
    const xd = await sponteCall("GetLinhaDigitavelBoletos", { nContaReceberID: conta, nNumeroParcela: parc });
    const linha = (xd.match(/<LinhaDigitavel>([^<]*)</) ?? [])[1];
    if (linha && linha !== "0") return { linha_digitavel: linha };
    return { indisponivel: true, motivo: retorno(xl).replace(/^\d+\s*-\s*/, "") || "Pagamento online ainda não disponível para esta parcela." };
}
