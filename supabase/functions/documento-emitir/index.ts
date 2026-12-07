// documento-emitir — registra a emissão de um documento oficial (histórico escolar) e devolve código + hash.
//   emitir { tipo, aluno_id, aluno_nome, curso, conteudo }  (admin, secretaria, coordenador)
//   revogar { codigo, motivo }                               (admin)
// O hash é calculado AQUI (SHA-256 do JSON canônico do conteúdo) e o IP vem do cabeçalho do pedido: o navegador não decide nenhum dos dois.
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { identify, isAdmin, jsonRes } from "../_shared/ai.ts";
import { registrarDocumento } from "../_shared/documento.ts";

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return jsonRes({}, 200);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const caller = await identify(req, db);
    if (!caller || caller.kind !== "user") return jsonRes({ error: "Sem permissão." }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "emitir");

    if (action === "revogar") {
        if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
        const { data, error } = await db.from("documentos_emitidos").update({ revogado_em: new Date().toISOString(), revogado_motivo: String(body.motivo ?? "").slice(0, 300) || null })
            .eq("codigo", String(body.codigo ?? "")).is("revogado_em", null).select("codigo");
        return error || !data?.length ? jsonRes({ error: "Não foi possível revogar." }, 409) : jsonRes({ ok: true });
    }

    if (!["admin", "secretaria", "coordenador"].includes(caller.role)) return jsonRes({ error: "Sem permissão para emitir." }, 403);
    const conteudo = body.conteudo;
    if (!conteudo || typeof conteudo !== "object") return jsonRes({ error: "Dados inválidos." }, 400);
    const alunoId = Number(body.aluno_id) || null;
    if (alunoId) {
        const { data: a } = await db.from("ac_alunos").select("aluno_id").eq("aluno_id", alunoId).maybeSingle();
        if (!a) return jsonRes({ error: "Aluno não encontrado." }, 404);
    }
    const { data: prof } = await db.from("profiles").select("full_name").eq("id", caller.id).maybeSingle();
    const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
    const r = await registrarDocumento(db, {
        tipo: String(body.tipo ?? ""), alunoId, alunoNome: String(body.aluno_nome ?? ""), curso: body.curso ? String(body.curso) : null, conteudo,
        emitidoPor: caller.id, emitidoPorNome: prof?.full_name ?? null, ip, agente: req.headers.get("user-agent"),
    });
    return r.ok ? jsonRes({ ok: true, codigo: r.codigo, hash: r.hash, emitido_em: r.emitido_em }) : jsonRes({ error: r.error }, r.status);
});
