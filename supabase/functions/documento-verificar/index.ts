// documento-verificar — verificação PÚBLICA de autenticidade (sem JWT). { codigo } → dados mínimos do documento.
// Mostra só nome, curso, tipo, data e hash (nunca notas, CPF, IP ou quem emitiu); recalcula o hash do conteúdo guardado para provar a integridade.
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { jsonRes } from "../_shared/ai.ts";
import { canonico, sha256, TIPOS_DOCUMENTO } from "../_shared/documento.ts";

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return jsonRes({}, 200);
    const body = await req.json().catch(() => ({}));
    const codigo = String(body.codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (codigo.length !== 12) return jsonRes({ encontrado: false });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const formatado = `${codigo.slice(0, 4)}-${codigo.slice(4, 8)}-${codigo.slice(8, 12)}`;
    const { data: d } = await db.from("documentos_emitidos").select("tipo, aluno_nome, curso, conteudo, hash, emitido_em, revogado_em").eq("codigo", formatado).maybeSingle();
    if (!d) return jsonRes({ encontrado: false });
    const integro = (await sha256(canonico(d.conteudo))) === d.hash;
    return jsonRes({ encontrado: true, codigo: formatado, tipo: d.tipo, tipo_nome: TIPOS_DOCUMENTO[d.tipo] ?? "Documento", aluno_nome: d.aluno_nome, curso: d.curso, emitido_em: d.emitido_em, hash: d.hash, integro, revogado: !!d.revogado_em });
});
