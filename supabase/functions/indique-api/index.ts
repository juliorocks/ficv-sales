// indique-api — "Indique e Ganhe" (graduação).
//   painel          (JWT do aluno)  → elegibilidade, link pessoal, indicações e desconto acumulado
//   indicar         (JWT do aluno)  → o aluno cadastra um indicado
//   publico_info    (sem login)     → primeiro nome de quem indica, para a página do link
//   publico_indicar (sem login)     → o próprio indicado se cadastra pelo link de quem o indicou
// Cada indicado vira lead (fonte "Indicação") na Entrada, sem dono e sem preferred_contact (a Vivi não saúda).
import { createClient } from "npm:@supabase/supabase-js@2.47.10";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const ETAPA_MATRICULADO = 6;
const CURSOS = ["Direito", "Teologia Presencial", "Teologia EAD", "Psicologia"];
const CURSO_ID: Record<string, number> = { "Direito": 4, "Teologia Presencial": 5, "Teologia EAD": 8, "Psicologia": 20 };

const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
function fone(s: unknown): string | null {
    let d = digits(s);
    if (d.length === 10 || d.length === 11) d = "55" + d;
    return d.length >= 12 && d.length <= 13 && d.startsWith("55") ? d : null;
}
const nomeOk = (s: unknown) => { const n = String(s ?? "").trim().replace(/\s+/g, " "); return n.split(" ").length >= 2 && n.length <= 120 ? n : null; };
const emailOk = (s: unknown) => { const e = String(s ?? "").trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 160 ? e : null; };

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const b = await req.json().catch(() => ({}));
    const action = String(b.action ?? "");

    const { data: cfg } = await db.from("ind_config").select("*").eq("id", 1).maybeSingle();
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const aberta = !!cfg?.ativa && hoje >= cfg.inicio && hoje <= cfg.fim;

    async function codigoDe(alunoId: string): Promise<string> {
        const { data } = await db.from("ind_codigos").select("codigo").eq("aluno_id", alunoId).maybeSingle();
        if (data) return data.codigo;
        const alfa = "abcdefghjkmnpqrstuvwxyz23456789";
        for (let t = 0; t < 8; t++) {
            const c = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => alfa[x % alfa.length]).join("");
            const { error } = await db.from("ind_codigos").insert({ aluno_id: alunoId, codigo: c });
            if (!error) return c;
            const { data: de } = await db.from("ind_codigos").select("codigo").eq("aluno_id", alunoId).maybeSingle();
            if (de) return de.codigo;
        }
        throw new Error("codigo");
    }

    async function graduacao(a: { sponte_aluno_id: number | null; nivel: string | null }): Promise<{ ok: boolean; curso: string | null }> {
        let curso: string | null = null;
        if (a.sponte_aluno_id) {
            const { data } = await db.from("sponte_matriculas").select("nome_curso, nome_turma").eq("aluno_id", a.sponte_aluno_id).eq("situacao_id", 1);
            const g = (data ?? []).filter((m: any) => !/p[óo]s/i.test(`${m.nome_curso ?? ""} ${m.nome_turma ?? ""}`));
            if (g.length) {
                const t = `${g[0].nome_turma ?? ""} ${g[0].nome_curso ?? ""}`.toLowerCase();
                curso = /direito|djireito/.test(t) ? "Direito" : /psicolog/.test(t) ? "Psicologia" : /teolog/.test(t) ? (/\bead\b/.test(t) ? "Teologia EAD" : "Teologia Presencial") : null;
                return { ok: true, curso };
            }
        }
        return { ok: false, curso };
    }

    // cria ou reaproveita o lead; devolve o id e se já existia
    async function lead(p: { nome: string; tel: string; email: string | null; curso: string | null; indicador: string; indicadorCurso: string | null; avisou: boolean | null; origem: string }) {
        const obs = [`🎁 Indique e Ganhe — indicado por ${p.indicador}${p.indicadorCurso ? ` (aluno de ${p.indicadorCurso})` : ""}.`,
            p.origem === "link" ? "O próprio indicado preencheu pelo link de indicação." : p.avisou === true ? "O aluno já avisou o amigo." : p.avisou === false ? "O aluno ainda vai avisar o amigo." : ""].filter(Boolean).join("\n");
        const { data: ex } = await db.from("leads").select("id").like("telefone", `%${p.tel.slice(-8)}`).order("id", { ascending: false }).limit(1);
        if (ex?.length) {
            const agora = new Date().toISOString();
            await db.from("lead_notes").insert({ lead_id: ex[0].id, note: obs + "\n(O lead já existia antes da indicação; voltou para a Entrada, mantendo o atendente.)", created_at: agora });
            await db.from("leads").update({ stage_id: 1, stage_entry_date: agora, updated_at: agora }).eq("id", ex[0].id).neq("stage_id", 1);
            return { id: ex[0].id as number, jaExistia: true };
        }
        const now = new Date().toISOString();
        const { data, error } = await db.from("leads").insert({
            nome_completo: p.nome, telefone: p.tel, email: p.email, stage_id: 1, source_id: 6, fonte_lead: "Indique e Ganhe",
            curso_interesse: p.curso ? CURSO_ID[p.curso] ?? null : null, curso_interesse_nome: p.curso, observacoes: obs,
            temperatura: "morno", data_entrada: now, stage_entry_date: now, from_marketing_form: false,
        }).select("id").single();
        if (error) throw new Error("lead:" + error.message);
        return { id: data.id as number, jaExistia: false };
    }

    async function registrar(ind: { id: string; nome: string; cpf: string | null; curso: string | null }, d: { nome: string; tel: string; email: string | null; curso: string | null; avisou: boolean | null; origem: "formulario" | "link" }) {
        const { data: dup } = await db.from("ind_indicacoes").select("id").eq("indicador_aluno_id", ind.id).like("telefone", `%${d.tel.slice(-8)}`).maybeSingle();
        if (dup) return { duplicada: true };
        const l = await lead({ nome: d.nome, tel: d.tel, email: d.email, curso: d.curso, indicador: ind.nome, indicadorCurso: ind.curso, avisou: d.avisou, origem: d.origem });
        const { error } = await db.from("ind_indicacoes").insert({
            indicador_aluno_id: ind.id, indicador_nome: ind.nome, indicador_cpf: ind.cpf, indicador_curso: ind.curso,
            nome: d.nome, telefone: d.tel, email: d.email, curso_interesse: d.curso, avisou: d.avisou, origem: d.origem, lead_id: l.id, lead_ja_existia: l.jaExistia,
        });
        if (error) throw new Error("ind:" + error.message);
        return { duplicada: false, jaExistia: l.jaExistia };
    }

    try {
        // ── públicas ──
        if (action === "publico_info" || action === "publico_indicar") {
            const codigo = String(b.codigo ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);
            const { data: c } = await db.from("ind_codigos").select("aluno_id").eq("codigo", codigo).maybeSingle();
            if (!c) return j({ error: "Link de indicação inválido." }, 404);
            const { data: a } = await db.from("alunos").select("id, nome, cpf, sponte_aluno_id, nivel").eq("id", c.aluno_id).maybeSingle();
            if (!a) return j({ error: "Link de indicação inválido." }, 404);
            const primeiro = String(a.nome ?? "").trim().split(/\s+/)[0] ?? "";
            if (action === "publico_info") return j({ indicador: primeiro, aberta, cursos: CURSOS });
            if (!aberta) return j({ error: "A campanha Indique e Ganhe não está aberta no momento." }, 409);
            const nome = nomeOk(b.nome), tel = fone(b.telefone);
            if (!nome) return j({ error: "Informe seu nome completo." }, 400);
            if (!tel) return j({ error: "Informe um WhatsApp válido com DDD." }, 400);
            if (b.email && !emailOk(b.email)) return j({ error: "E-mail inválido." }, 400);
            const curso = CURSOS.includes(String(b.curso)) ? String(b.curso) : null;
            const g = await graduacao(a);
            const r = await registrar({ id: a.id, nome: a.nome, cpf: digits(a.cpf) || null, curso: g.curso }, { nome, tel, email: b.email ? emailOk(b.email) : null, curso, avisou: null, origem: "link" });
            return j({ ok: true, duplicada: r.duplicada, indicador: primeiro });
        }

        // ── do aluno logado ──
        const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
        const { data: { user } } = await db.auth.getUser(jwt);
        if (!user?.email?.endsWith("@aluno.ficv.br")) return j({ error: "Sessão inválida." }, 401);
        const { data: aluno } = await db.from("alunos").select("id, nome, cpf, sponte_aluno_id, nivel").eq("id", user.id).maybeSingle();
        if (!aluno) return j({ error: "Sessão inválida." }, 401);
        const g = await graduacao(aluno);

        if (action === "painel") {
            if (!g.ok) return j({ elegivel: false, aberta });
            const codigo = await codigoDe(aluno.id);
            await db.rpc("ind_sincronizar", { p_indicador: aluno.id });
            const { data: ind } = await db.from("ind_indicacoes").select("*").eq("indicador_aluno_id", aluno.id).neq("status", "cancelada").order("criado_em", { ascending: false });
            const ids = (ind ?? []).map((i: any) => i.lead_id).filter(Boolean);
            const etapas: Record<number, number> = {};
            if (ids.length) { const { data: ls } = await db.from("leads").select("id, stage_id").in("id", ids); for (const l of ls ?? []) etapas[l.id] = l.stage_id; }
            const lista = (ind ?? []).map((i: any) => ({
                id: i.id, nome: i.nome, curso: i.curso_interesse, criado_em: i.criado_em, origem: i.origem,
                status: i.status === "indicado" && etapas[i.lead_id] === ETAPA_MATRICULADO ? "matriculado" : i.status,
                aplicado: !!i.desconto_aplicado_em, matriculado_em: i.matriculado_em, pago_em: i.pago_em,
            }));
            const conta = lista.filter((i: any) => i.status === "pago").length;
            const limite = cfg?.max_indicacoes ?? 4, valor = Number(cfg?.valor_desconto ?? 100);
            return j({
                elegivel: true, aberta, codigo, curso: g.curso, cursos: CURSOS, inicio: cfg?.inicio, fim: cfg?.fim, valor, limite,
                confirmadas: Math.min(conta, limite), desconto: Math.min(conta, limite) * valor, indicacoes: lista,
            });
        }

        if (action === "indicar") {
            if (!g.ok) return j({ error: "A campanha é para alunos de graduação." }, 403);
            if (!aberta) return j({ error: "A campanha Indique e Ganhe não está aberta no momento." }, 409);
            const nome = nomeOk(b.nome), tel = fone(b.telefone);
            if (!nome) return j({ error: "Informe o nome completo do indicado." }, 400);
            if (!tel) return j({ error: "Informe um WhatsApp válido, com DDD." }, 400);
            if (b.email && !emailOk(b.email)) return j({ error: "E-mail do indicado inválido." }, 400);
            if (tel.slice(-8) === digits(b.meu_telefone).slice(-8) && digits(b.meu_telefone)) return j({ error: "Você não pode indicar a si mesmo." }, 400);
            const curso = CURSOS.includes(String(b.curso)) ? String(b.curso) : null;
            const r = await registrar({ id: aluno.id, nome: aluno.nome, cpf: digits(aluno.cpf) || null, curso: g.curso }, { nome, tel, email: b.email ? emailOk(b.email) : null, curso, avisou: typeof b.avisou === "boolean" ? b.avisou : null, origem: "formulario" });
            if (r.duplicada) return j({ error: "Você já indicou essa pessoa." }, 409);
            return j({ ok: true });
        }
        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("indique-api:", (e as Error).message);
        return j({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
    }
});
