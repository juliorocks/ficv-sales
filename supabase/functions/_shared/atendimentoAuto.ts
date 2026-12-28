// Abre sozinho o atendimento no Portal para aluno que pede suporte pelo WhatsApp comercial (2026-12-28).
import { ensureAlunoAccountById } from "./aluno.ts";
import { cursoDoAluno } from "./cursoChamado.ts";
import { portalUrl } from "./email.ts";

const FINANCEIRO = /\b(financeiro|boletos?|parcelas?|mensalidades?|pagamento|segunda via|cobran[çc]a|d[ée]bito)\b/i;

export function categoriaDoTexto(texto: string): string {
    return FINANCEIRO.test(texto) ? "financeiro" : "secretaria";
}

export async function abrirAtendimentoDoAluno(db: any, p: { telefone: string; texto: string; leadId?: number | null }):
    Promise<{ ok: true; protocolo: string; novo: boolean; link: string; nome: string } | { ok: false; motivo: string }> {
    const { data: sponteId } = await db.rpc("aluno_ativo_id_por_telefone", { p_phone: p.telefone });
    if (!sponteId) return { ok: false, motivo: "sem matrícula ativa para o telefone" };
    const r = await ensureAlunoAccountById(db, Number(sponteId));
    if (r.error || !r.aluno) return { ok: false, motivo: r.error ?? "sem conta no Portal" };
    const aluno = r.aluno;
    const categoria = categoriaDoTexto(p.texto);
    const link = await portalUrl();

    const { data: aberto } = await db.from("tickets").select("id, protocolo").eq("aluno_id", aluno.id).eq("categoria", categoria)
        .not("status", "in", "(resolvido,fechado)").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (aberto) return { ok: true, protocolo: aberto.protocolo, novo: false, link, nome: aluno.nome };

    const curso = await cursoDoAluno(db, Number(sponteId));
    const titulo = categoria === "financeiro" ? "Financeiro (pedido pelo WhatsApp)" : "Secretaria (pedido pelo WhatsApp)";
    const { data: t, error } = await db.from("tickets").insert({
        protocolo: "", titulo, categoria, prioridade: "media", status: "aberto", origem: "portal",
        aluno_id: aluno.id, aluno_nome: aluno.nome, aluno_email: aluno.email || null,
        curso_id: curso.curso_id, curso_nome: curso.curso_nome, nivel: curso.nivel ?? aluno.nivel ?? null,
        ...(p.leadId ? { lead_id: p.leadId } : {}),
    }).select("id, protocolo").single();
    if (error || !t) return { ok: false, motivo: error?.message ?? "falha ao criar" };
    await db.from("ticket_messages").insert({
        ticket_id: t.id, autor_id: aluno.id, autor_nome: aluno.nome, autor_role: "aluno", interno: false,
        conteudo: `Mensagem enviada pelo WhatsApp:\n\n${p.texto.slice(0, 1500)}`,
    });
    return { ok: true, protocolo: t.protocolo, novo: true, link, nome: aluno.nome };
}
