// aluno-portal — dados do Sponte do aluno LOGADO no Portal do Aluno (/aluno).
// Só enxerga o próprio aluno: o AlunoID vem de alunos.sponte_aluno_id do usuário
// do JWT, nunca do corpo da requisição.
//
//   overview                                  → dados, matrículas (+ períodos só-Moodle, ver
//                                                abaixo), parcelas
//   boletim  { turma_id }                     → notas/faltas por disciplina
//   boletim  { turmas: [{turma_id, turma}] }  → o mesmo, de vários períodos de uma vez
//                                                (turma_id negativo = período só-Moodle, ver
//                                                periodosExtrasDoMoodle)
//   foto                                      → foto do aluno (data URL) ou null
//   pagamento { conta_receber_id, numero_parcela } → link Sponte Pay ou linha digitável
//
// overview/boletim reusam _shared/alunoPortalCore.ts (mesma lógica usada por staff-tickets
// pro atendente ver o painel de QUALQUER aluno durante um chamado — garante que os dois
// mostrem exatamente o mesmo dado).
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { alunoFoto, alunoPagamento } from "../_shared/alunoSponte.ts";
import { boletimFor, overviewFor } from "../_shared/alunoPortalCore.ts";
import { registrarDocumento } from "../_shared/documento.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await db.auth.getUser(jwt);
    if (!user?.email?.endsWith("@aluno.ficv.br")) return j({ error: "Sessão inválida." }, 401);
    const { data: aluno } = await db.from("alunos").select("id, nome, cpf, email, telefone, ra, sponte_aluno_id, nivel").eq("id", user.id).maybeSingle();
    if (!aluno) return j({ error: "Sessão inválida." }, 401);

    // Meu Cadastro: matrículas feitas pelo nosso fluxo (sem Sponte) e o contrato assinado. Não depende do Sponte.
    {
        const b0 = await req.clone().json().catch(() => ({}));
        if (b0.action === "cadastro_editar") {
            const email = String(b0.email ?? "").trim().toLowerCase();
            const tel = String(b0.telefone ?? "").replace(/\D/g, "");
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return j({ error: "E-mail inválido." }, 400);
            if (tel && (tel.length < 10 || tel.length > 13)) return j({ error: "Telefone inválido. Use DDD + número." }, 400);
            const { data: ok, error } = await db.from("alunos").update({ email: email || null, telefone: tel || null }).eq("id", aluno.id).select("id");
            if (error || !ok?.length) return j({ error: "Não foi possível salvar agora." }, 500);
            return j({ ok: true, email: email || null, telefone: tel || null });
        }
        if (b0.action === "cadastro" || b0.action === "contrato_pdf") {
            const cpf = String(aluno.cpf ?? "").replace(/\D/g, "");
            if (cpf.length !== 11) return j({ matriculas: [] });
            const { data: ms } = await db.from("mat_matriculas")
                .select("id, numero, status, criado_em, aluno, responsavel, responsavel_e_aluno, condicoes")
                .eq("aluno->>cpf", cpf).neq("status", "expirada").order("criado_em", { ascending: false });
            if (b0.action === "contrato_pdf") {
                const m = (ms ?? []).find((x: any) => x.id === b0.matricula_id);
                if (!m) return j({ error: "Contrato não encontrado." }, 404);
                const { data: ac } = await db.from("contrato_aceites").select("pdf_path").eq("matricula_id", m.id).not("pdf_path", "is", null).limit(1).maybeSingle();
                if (!ac?.pdf_path) return j({ error: "Contrato ainda não assinado." }, 404);
                const { data: arq } = await db.storage.from("contratos").download(ac.pdf_path);
                if (!arq) return j({ error: "PDF indisponível." }, 404);
                return new Response(await arq.arrayBuffer(), { headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="contrato-${m.numero}.pdf"` } });
            }
            const ids = (ms ?? []).map((m: any) => m.id);
            const { data: acs } = ids.length ? await db.from("contrato_aceites").select("matricula_id, aceito_em, pdf_path, papel").in("matricula_id", ids) : { data: [] };
            return j({
                dados: { nome: aluno.nome, cpf, email: aluno.email, telefone: aluno.telefone, ra: aluno.ra },
                matriculas: (ms ?? []).map((m: any) => {
                    const a = (acs ?? []).find((x: any) => x.matricula_id === m.id);
                    const o = m.condicoes?.oferta ?? {};
                    return {
                        id: m.id, numero: m.numero, status: m.status, criado_em: m.criado_em, aluno: m.aluno, responsavel: m.responsavel_e_aluno ? null : m.responsavel,
                        curso: o.curso, semestre_letivo: o.semestre_letivo, periodo_letivo: o.periodo_letivo, turno: o.turno, modalidade: o.modalidade,
                        data_inicio: o.data_inicio, valor_total: o.valor_total, num_parcelas: o.num_parcelas, valor_parcela: o.valor_parcela, dia_vencimento: o.dia_vencimento,
                        aceito_em: a?.aceito_em ?? null, pdf: !!a?.pdf_path,
                    };
                }),
            });
        }
    }

    if (!aluno?.sponte_aluno_id) {
        // conta criada pela matrícula interna (sem Sponte): Início, Financeiro e Notas saem das nossas tabelas
        const body = await req.json().catch(() => ({}));
        const action = body.action ?? "overview";
        const ov = await visaoInterna(db, aluno);
        if (!ov) return j({ error: "Sua conta ainda não está ligada ao Sponte. Procure a secretaria." }, 404);
        if (action === "overview") return j(ov);
        if (action === "boletim") return j({ turmas: (Array.isArray(body.turmas) ? body.turmas : []).slice(0, 20).map((x: any) => ({ turma_id: Number(x?.turma_id), turma: x?.turma ?? null, disciplinas: [] })) });
        if (action === "foto") return j({ foto: null });
        if (action === "pagamento") return j({ indisponivel: true, motivo: "O pagamento online das próximas parcelas será liberado em breve. Se precisar, abra um chamado no Financeiro." });
        return j({ error: "Esta ação ainda não está disponível para a sua conta." }, 400);
    }
    const A = aluno.sponte_aluno_id;

    try {
        const body = await req.json().catch(() => ({}));
        const action = body.action ?? "overview";

        if (action === "overview") return j(await overviewFor(db, aluno as any));

        // Declaração de matrícula com autenticidade (código, hash, IP): o servidor monta o conteúdo com os dados do Sponte, o navegador só pede
        if (action === "declaracao_emitir") {
            const desde = new Date(Date.now() - 3600_000).toISOString();
            const { count } = await db.from("documentos_emitidos").select("id", { count: "exact", head: true }).eq("emitido_por", aluno.id).gte("emitido_em", desde);
            if ((count ?? 0) >= 10) return j({ error: "Você já gerou várias declarações na última hora. Tente de novo mais tarde." }, 429);
            const ov = await overviewFor(db, aluno as any);
            const vig = ov.matriculas.find((m: any) => /vigente|ativ|cursando/i.test(m.situacao ?? "")) ?? ov.matriculas[0] ?? null;
            const r = await registrarDocumento(db, {
                tipo: "declaracao_matricula", alunoId: A, alunoNome: String(ov.aluno.nome ?? aluno.nome ?? ""), curso: vig?.curso ?? null,
                conteudo: { origem: "portal", nome: ov.aluno.nome ?? null, ra: ov.aluno.ra ?? null, nascimento: ov.aluno.data_nascimento ?? null, cpf: ov.aluno.cpf ?? null, curso: vig?.curso ?? null, turma: vig?.turma ?? null, situacao: vig?.situacao ?? null },
                emitidoPor: aluno.id, emitidoPorNome: String(ov.aluno.nome ?? ""), ip: (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null, agente: req.headers.get("user-agent"),
            });
            return r.ok ? j({ codigo: r.codigo, hash: r.hash, emitido_em: r.emitido_em }) : j({ error: r.error }, r.status);
        }

        if (action === "boletim") {
            const r = await boletimFor(A, aluno.email ?? null, body);
            return j(r.body, r.status);
        }

        if (action === "foto") {
            // nossa foto primeiro (aluno, secretaria ou Moodle); sem registro, a do app do Sponte
            const { data: f } = await db.from("ac_alunos_foto").select("foto, origem").eq("aluno_id", A).maybeSingle();
            if (f?.foto) return j({ foto: f.foto });
            if (f && (f.origem === "secretaria" || f.origem === "portal")) return j({ foto: null });
            return j({ foto: await alunoFoto(A) });
        }

        if (action === "foto_salvar") {
            const foto = body.foto == null ? null : String(body.foto);
            if (foto !== null && (!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(foto) || foto.length > 900_000)) return j({ error: "Foto inválida. Use uma imagem JPG ou PNG de até 600 KB." }, 400);
            const { error } = await db.from("ac_alunos_foto").upsert({ aluno_id: A, foto, origem: "portal", lida_em: new Date().toISOString() }, { onConflict: "aluno_id" });
            if (error) return j({ error: "Não foi possível salvar a foto." }, 500);
            return j({ ok: true });
        }

        if (action === "pagamento") {
            const r = await alunoPagamento(A, Number(body.conta_receber_id), Number(body.numero_parcela));
            if (r.notFound) return j({ error: "Parcela não encontrada." }, 404);
            return j(r);
        }

        return j({ error: "Ação desconhecida." }, 400);
    } catch (e) {
        console.error("aluno-portal:", e);
        return j({ error: (e as Error).message.includes("Token do Sponte") ? "Portal em manutenção (Sponte não configurado)." : "Não foi possível falar com o Sponte agora. Tente de novo em instantes." }, 502);
    }
});


/** Visão do aluno que veio pela matrícula interna: mesmo formato do overview do Sponte, com as parcelas de mat_parcelas. */
async function visaoInterna(db: any, aluno: any) {
    const cpf = String(aluno.cpf ?? "").replace(/\D/g, "");
    if (!cpf) return null;
    const { data: ms } = await db.from("mat_matriculas").select("id, numero, status, aluno, condicoes, pago_em").eq("aluno->>cpf", cpf).eq("status", "ativa").order("criado_em", { ascending: false });
    if (!ms?.length) return null;
    const ids = ms.map((m: any) => m.id);
    const { data: ps } = await db.from("mat_parcelas").select("matricula_id, numero, categoria, vencimento, valor, valor_pago, data_pagamento, situacao, forma").in("matricula_id", ids).neq("situacao", "Cancelada").order("vencimento");
    const numDe = new Map<string, number>(ms.map((m: any) => [m.id, m.numero]));
    const p0 = ms[0];
    return {
        aluno: { nome: aluno.nome, ra: aluno.ra ?? null, email: aluno.email ?? null, celular: aluno.telefone ?? null, situacao: "Vigente", turma_atual: p0.condicoes?.oferta?.curso ?? null, inadimplente: false, data_nascimento: p0.aluno?.nascimento ?? null, cpf: aluno.cpf ?? null },
        matriculas: ms.map((m: any) => {
            const o = m.condicoes?.oferta ?? {};
            return { contrato_id: m.numero, curso: o.curso ?? null, turma: o.curso ?? null, turma_id: -1, situacao: "Vigente", data_matricula: (m.pago_em ?? "").slice(0, 10) || null, data_inicio: o.data_inicio ?? null, data_termino: o.data_termino ?? null, numero_contrato: String(m.numero) };
        }),
        parcelas: (ps ?? []).map((x: any) => ({
            conta_receber_id: numDe.get(x.matricula_id) ?? 0, numero_parcela: x.numero, vencimento: x.vencimento, valor: Number(x.valor), valor_pago: x.valor_pago == null ? null : Number(x.valor_pago),
            data_pagamento: x.data_pagamento, situacao: x.situacao, forma: /pix/i.test(x.forma ?? "") ? "PIX" : /cartao/i.test(x.forma ?? "") ? "Cartão de crédito" : /boleto/i.test(x.forma ?? "") ? "Boleto" : x.forma, categoria: x.categoria, bolsa: null,
        })),
    };
}
