// aluno-docs — documentos do aluno (enviados por ele no Portal ou pela secretaria) e lista de obrigatórios com prazo.
// Aluno (JWT @aluno.ficv.br): meus, enviar, baixar, excluir — sempre só o próprio CPF (vem da conta, nunca do corpo).
// Equipe (JWT de staff): listar, enviar, revisar, baixar, excluir (admin/secretaria/coordenador escrevem; agent só lê);
//   tipos_salvar, tipo_excluir, config_salvar (admin).
// Arquivos no bucket privado `aluno-docs`; o download volta em base64 (o link assinado aponta para o host interno).
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { identify, isAdmin } from "../_shared/ai.ts";
import { emailLayout, escHtml, portalUrl, sendEmail } from "../_shared/email.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const MIMES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX = 6 * 1024 * 1024;
const dig = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const fmtCpf = (c: string) => c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
const seguro = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80) || "arquivo";
const de64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const em64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");

    // aviso por e-mail perto do prazo (cron diário ou admin): 7, 3 e 1 dia antes e 3 dias depois de vencido, mais urgentes primeiro, até o teto diário
    if (action === "avisar") {
        const c = await identify(req, db);
        if (!c || !(c.kind === "service" || (c.kind === "user" && c.role === "admin"))) return j({ error: "Sem permissão." }, 403);
        const { data: cfg } = await db.from("doc_config").select("limite_email_dia,aviso_ativo").eq("id", 1).single();
        if (!cfg?.aviso_ativo && !body.forcar) return j({ ok: true, enviados: 0, motivo: "avisos desligados" });
        const inicioDia = new Date(Date.now() - 24 * 3600_000).toISOString();
        const { count: hoje } = await db.from("doc_avisos").select("cpf", { count: "exact", head: true }).gte("enviado_em", inicioDia);
        const folga = Math.max(0, (cfg?.limite_email_dia ?? 40) - (hoje ?? 0));
        if (!folga) return j({ ok: true, enviados: 0, motivo: "teto diário atingido" });
        const { data: cands, error } = await db.rpc("doc_avisos_candidatos", { p_limite: folga });
        if (error) return j({ error: "Falha ao listar quem avisar." }, 500);
        const base = await portalUrl();
        const link = `${base.includes("/aluno") ? base : base + "/aluno"}?aba=documentos`;
        const dt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
        let enviados = 0, falhas = 0;
        for (const x of (cands ?? []) as any[]) {
            const primeiro = String(x.nome ?? "").trim().split(/\s+/)[0] || "aluno(a)";
            const lista = `<ul style="margin:8px 0 8px 18px;padding:0">${(x.pendentes as string[]).map((n) => `<li>${escHtml(n)}</li>`).join("")}</ul>`;
            const assunto = x.marco === -3 ? "Seu cadastro na FICV está com documentos pendentes" : x.marco === 1 ? "Último dia para enviar seus documentos" : `Faltam ${x.dias} dias para completar seu cadastro na FICV`;
            const frase = x.marco === -3 ? `O prazo para enviar seus documentos venceu em <b>${dt(x.prazo)}</b> e ainda faltam:` : x.dias <= 0 ? `O prazo para enviar seus documentos termina <b>hoje</b>. Ainda faltam:` : `Seu prazo para enviar os documentos do cadastro vai até <b>${dt(x.prazo)}</b> (${x.dias} dia${x.dias === 1 ? "" : "s"}). Ainda faltam:`;
            const html = emailLayout(assunto, `<p>Olá, ${escHtml(primeiro)}!</p><p>${frase}</p>${lista}<p>Você envia tudo pelo Portal do Aluno, na aba <b>Documentos</b> (PDF ou foto legível).</p>`, { label: "Enviar meus documentos", url: link });
            const r = await sendEmail(x.email, assunto, html);
            if (r.ok) { enviados++; await db.from("doc_avisos").upsert({ cpf: x.cpf, marco: x.marco, enviado_em: new Date().toISOString() }); } else { falhas++; if (/Resend não configurada|HTTP 429/.test(r.error ?? "")) break; }
        }
        return j({ ok: true, enviados, falhas, candidatos: (cands ?? []).length });
    }

    let quem: { tipo: "aluno" | "equipe"; cpf?: string; id: string; nome: string; podeEscrever: boolean; admin: boolean; alunoId?: number };
    const { data: { user } } = await db.auth.getUser(jwt);
    if (user?.email?.endsWith("@aluno.ficv.br")) {
        const { data: a } = await db.from("alunos").select("id,nome,cpf,sponte_aluno_id").eq("id", user.id).maybeSingle();
        const cpf = dig(a?.cpf);
        if (!a || cpf.length !== 11) return j({ error: "Sessão inválida." }, 401);
        quem = { tipo: "aluno", cpf, id: a.id, nome: a.nome ?? "", podeEscrever: true, admin: false, alunoId: a.sponte_aluno_id ?? undefined };
    } else {
        const c = await identify(req, db);
        if (!c || c.kind !== "user" || !["admin", "agent", "secretaria", "coordenador"].includes(c.role)) return j({ error: "Sem permissão." }, 403);
        const { data: p } = await db.from("profiles").select("full_name").eq("id", c.id).maybeSingle();
        quem = { tipo: "equipe", id: c.id, nome: p?.full_name ?? "Secretaria", podeEscrever: ["admin", "secretaria", "coordenador"].includes(c.role), admin: isAdmin(c) };
    }

    // ── administração dos tipos e do prazo ──
    if (action === "tipos_salvar" || action === "tipo_excluir" || action === "config_salvar") {
        if (quem.tipo !== "equipe" || !quem.admin) return j({ error: "Só admin." }, 403);
        if (action === "config_salvar") {
            const prazo = Math.max(1, Math.min(365, Number(body.prazo_dias) || 30));
            const lim = Math.max(1, Math.min(2000, Number(body.limite_email_dia) || 40));
            const { error } = await db.from("doc_config").update({ prazo_dias: prazo, limite_email_dia: lim, aviso_ativo: body.aviso_ativo !== false, atualizado_em: new Date().toISOString() }).eq("id", 1);
            return error ? j({ error: "Não foi possível salvar." }, 500) : j({ ok: true });
        }
        if (action === "tipo_excluir") {
            const { error } = await db.from("doc_tipos").delete().eq("id", Number(body.id));
            return error ? j({ error: "Não foi possível excluir." }, 500) : j({ ok: true });
        }
        const t = body.tipo ?? {};
        const nome = String(t.nome ?? "").trim().slice(0, 120);
        if (!nome) return j({ error: "Informe o nome do documento." }, 400);
        const linha = { nome, descricao: String(t.descricao ?? "").trim().slice(0, 300) || null, nivel: ["todos", "graduacao", "pos"].includes(t.nivel) ? t.nivel : "todos", obrigatorio: !!t.obrigatorio, ativo: t.ativo !== false, ordem: Number(t.ordem) || 0 };
        const r = t.id ? await db.from("doc_tipos").update(linha).eq("id", Number(t.id)).select("id") : await db.from("doc_tipos").insert(linha).select("id");
        return r.error || !r.data?.length ? j({ error: "Não foi possível salvar." }, 500) : j({ ok: true });
    }

    const cpf = quem.tipo === "aluno" ? quem.cpf! : dig(body.cpf);
    if (cpf.length !== 11) return j({ error: "CPF do aluno não cadastrado." }, 400);

    const resumo = async () => {
        const { data: cfg } = await db.from("doc_config").select("prazo_dias,vigencia_desde").eq("id", 1).single();
        const { data: al } = await db.from("alunos").select("nivel,sponte_aluno_id,created_at").or(`cpf.eq.${cpf},cpf.eq.${fmtCpf(cpf)}`).limit(1).maybeSingle();
                const sid = al?.sponte_aluno_id ?? quem.alunoId ?? (Number(body.aluno_id) || null);
        const { data: niv } = await db.rpc("doc_niveis", { p_cpf: cpf, p_aluno_id: sid });
        const niveis: string[] = Array.isArray(niv) ? niv : [];
        const datas: string[] = [];
        if (sid) { const { data: ms } = await db.from("sponte_matriculas").select("data_matricula").eq("aluno_id", sid).in("situacao_id", [1, 6]).not("data_matricula", "is", null); (ms ?? []).forEach((m: any) => datas.push(String(m.data_matricula).slice(0, 10))); }
        const { data: mm } = await db.from("mat_matriculas").select("criado_em").eq("aluno->>cpf", cpf).eq("status", "ativa");
        (mm ?? []).forEach((m: any) => datas.push(String(m.criado_em).slice(0, 10)));
        const inicio = datas.length ? datas.sort().slice(-1)[0] : (al?.created_at ? String(al.created_at).slice(0, 10) : null);
        const base = [inicio, cfg!.vigencia_desde].filter(Boolean).sort().slice(-1)[0] as string;
        const fim = new Date(`${base}T12:00:00Z`); fim.setUTCDate(fim.getUTCDate() + cfg!.prazo_dias);
        const prazo = fim.toISOString().slice(0, 10);
        const hoje = new Date().toISOString().slice(0, 10);
        const dias = Math.round((new Date(`${prazo}T12:00:00Z`).getTime() - new Date(`${hoje}T12:00:00Z`).getTime()) / 86400000);

        const { data: tiposAll } = await db.from("doc_tipos").select("*").eq("ativo", true).order("ordem").order("id");
        const tipos = (tiposAll ?? []).filter((t: any) => t.nivel === "todos" || niveis.includes(t.nivel));
        const { data: docs } = await db.from("aluno_documentos").select("*").eq("cpf", cpf).order("enviado_em", { ascending: false });
        const visiveis = (docs ?? []).filter((d: any) => quem.tipo === "equipe" || d.origem === "aluno" || d.visivel_aluno);
        const lista = tipos.map((t: any) => {
            const dt = visiveis.filter((d: any) => d.tipo_id === t.id);
            const d = dt.find((x: any) => x.status === "aprovado") ?? dt[0] ?? null;
            return { id: t.id, nome: t.nome, descricao: t.descricao, obrigatorio: t.obrigatorio, nivel: t.nivel, status: d ? d.status : "pendente", doc: d };
        });
        const ids = new Set(tipos.map((t: any) => t.id));
        const extras = visiveis.filter((d: any) => !d.tipo_id || !ids.has(d.tipo_id));
        const pendentes = lista.filter((t: any) => t.obrigatorio && (t.status === "pendente" || t.status === "recusado"));
        return { tipos: lista, extras, pendentes: pendentes.map((t: any) => ({ id: t.id, nome: t.nome, status: t.status })), prazo, dias_restantes: dias, prazo_dias: cfg!.prazo_dias, nivel_conhecido: niveis.length > 0 };
    };

    if (action === "meus" || action === "listar") return j(await resumo());

    if (action === "tipos") {
        const { data } = await db.from("doc_tipos").select("*").order("ordem").order("id");
        const { data: cfg } = await db.from("doc_config").select("prazo_dias,vigencia_desde,limite_email_dia,aviso_ativo").eq("id", 1).single();
        return j({ tipos: data ?? [], config: cfg });
    }

    if (action === "enviar") {
        if (!quem.podeEscrever) return j({ error: "Sem permissão para enviar." }, 403);
        const mime = String(body.mime ?? "");
        if (!MIMES.includes(mime)) return j({ error: "Envie PDF, JPG, PNG ou WebP." }, 400);
        let bytes: Uint8Array;
        try { bytes = de64(String(body.base64 ?? "")); } catch { return j({ error: "Arquivo inválido." }, 400); }
        if (!bytes.length || bytes.length > MAX) return j({ error: "O arquivo deve ter até 6 MB." }, 400);
        const tipoId = body.tipo_id ? Number(body.tipo_id) : null;
        let nome = String(body.nome ?? "").trim().slice(0, 120);
        if (tipoId) {
            const { data: t } = await db.from("doc_tipos").select("nome").eq("id", tipoId).maybeSingle();
            if (!t) return j({ error: "Documento não encontrado." }, 404);
            nome = nome || t.nome;
            // reenvio: o anterior (que não foi aprovado) é substituído
            const { data: velhos } = await db.from("aluno_documentos").select("id,arquivo_path,status").eq("cpf", cpf).eq("tipo_id", tipoId);
            for (const v of (velhos ?? []).filter((x: any) => quem.tipo === "equipe" || x.status !== "aprovado")) {
                await db.storage.from("aluno-docs").remove([v.arquivo_path]); await db.from("aluno_documentos").delete().eq("id", v.id);
            }
            if (quem.tipo === "aluno" && (velhos ?? []).some((x: any) => x.status === "aprovado")) return j({ error: "Este documento já foi aprovado pela secretaria." }, 409);
        }
        if (!nome) return j({ error: "Informe o nome do documento." }, 400);
        const path = `${cpf}/${crypto.randomUUID()}-${seguro(String(body.nome_arquivo ?? nome))}`;
        const up = await db.storage.from("aluno-docs").upload(path, bytes, { contentType: mime, upsert: false });
        if (up.error) return j({ error: "Não foi possível guardar o arquivo agora." }, 500);
        const doEquipe = quem.tipo === "equipe";
        const { error } = await db.from("aluno_documentos").insert({
            cpf, tipo_id: tipoId, nome, origem: doEquipe ? "secretaria" : "aluno", arquivo_path: path, mime, tamanho: bytes.length,
            status: doEquipe && tipoId ? "aprovado" : "enviado", visivel_aluno: doEquipe ? body.visivel_aluno !== false : true,
            enviado_por: quem.id, enviado_por_nome: quem.nome, revisado_por: doEquipe && tipoId ? quem.id : null, revisado_em: doEquipe && tipoId ? new Date().toISOString() : null,
        });
        if (error) { await db.storage.from("aluno-docs").remove([path]); return j({ error: "Não foi possível registrar o documento." }, 500); }
        return j({ ok: true, ...(await resumo()) });
    }

    // as ações abaixo mexem num documento existente: ele precisa ser deste CPF
    const { data: d } = await db.from("aluno_documentos").select("*").eq("id", String(body.id ?? "")).eq("cpf", cpf).maybeSingle();
    if (!d) return j({ error: "Documento não encontrado." }, 404);
    if (quem.tipo === "aluno" && d.origem === "secretaria" && !d.visivel_aluno) return j({ error: "Documento não encontrado." }, 404);

    if (action === "baixar") {
        const { data: arq } = await db.storage.from("aluno-docs").download(d.arquivo_path);
        if (!arq) return j({ error: "Arquivo indisponível." }, 404);
        return j({ nome: d.nome, nome_arquivo: d.arquivo_path.split("/").pop()!.replace(/^[0-9a-f-]{36}-/, ""), mime: d.mime, base64: em64(new Uint8Array(await arq.arrayBuffer())) });
    }
    if (action === "excluir") {
        if (quem.tipo === "aluno" && (d.origem !== "aluno" || d.status === "aprovado")) return j({ error: "Este documento não pode ser removido por você." }, 403);
        if (quem.tipo === "equipe" && !quem.podeEscrever) return j({ error: "Sem permissão." }, 403);
        await db.storage.from("aluno-docs").remove([d.arquivo_path]);
        await db.from("aluno_documentos").delete().eq("id", d.id);
        return j({ ok: true, ...(await resumo()) });
    }
    if (action === "revisar") {
        if (quem.tipo !== "equipe" || !quem.podeEscrever) return j({ error: "Sem permissão." }, 403);
        const status = body.status === "aprovado" ? "aprovado" : body.status === "recusado" ? "recusado" : null;
        if (!status) return j({ error: "Situação inválida." }, 400);
        const motivo = status === "recusado" ? String(body.motivo ?? "").trim().slice(0, 300) : null;
        if (status === "recusado" && !motivo) return j({ error: "Informe o motivo da recusa." }, 400);
        const { data: ok } = await db.from("aluno_documentos").update({ status, motivo_recusa: motivo, revisado_por: quem.id, revisado_em: new Date().toISOString() }).eq("id", d.id).select("id");
        return ok?.length ? j({ ok: true, ...(await resumo()) }) : j({ error: "Não foi possível salvar." }, 500);
    }
    return j({ error: "Ação inválida." }, 400);
});
