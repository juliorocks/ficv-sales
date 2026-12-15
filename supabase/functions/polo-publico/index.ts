// polo-publico — página privada de cada polo (sem login: o acesso é o token longo do link do polo).
//   painel { token } -> dados do polo, links de matrícula por curso, vendas (só primeiro nome), comissões e materiais
//   baixar { token, material_id } -> conta o download do material
// Não devolve CPF, e-mail, telefone nem sobrenome do aluno.
import { pg } from "../_shared/db.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const TOKEN = /^[0-9a-f]{64}$/;
const primeiro = (n: string) => String(n ?? "").trim().split(/\s+/)[0] ?? "";

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const body = await req.json().catch(() => ({}));
        const token = String(body.token ?? "");
        if (!TOKEN.test(token)) return j({ error: "Link inválido." }, 404);
        const { data: po } = await db.from("polos").select("id,codigo,nome,cidade,uf,ativo,comissao_tipo,comissao_valor,comissao_base,meta_mensal,site_capa_path,supervisor:polo_supervisores(nome,email,whatsapp,foto,ativo)").eq("token", token).maybeSingle();
        if (!po || !po.ativo) return j({ error: "Link inválido ou polo desativado." }, 404);

        if (body.action === "baixar") {
            const id = String(body.material_id ?? "");
            const { data: mt } = await db.from("polo_materiais").select("id,downloads,polo_id").eq("id", id).eq("ativo", true).maybeSingle();
            if (!mt || (mt.polo_id && mt.polo_id !== po.id)) return j({ error: "Material não encontrado." }, 404);
            await db.from("polo_materiais").update({ downloads: (mt.downloads ?? 0) + 1 }).eq("id", mt.id);
            return j({ ok: true });
        }
        if (body.action !== "painel") return j({ error: "Ação inválida." }, 400);

        const sup = (po as any).supervisor?.ativo ? (po as any).supervisor : null;
        const hoje = new Date().toISOString().slice(0, 10);
        const [ofs, mats, vendas, coms] = await Promise.all([
            db.from("mat_ofertas").select("slug,nome,nivel,modalidade,semestre_letivo,valor_parcela,num_parcelas").eq("ativo", true).not("slug", "is", null).order("nome"),
            db.from("polo_materiais").select("id,titulo,descricao,categoria,pasta,tipo,arquivo_path,nome_arquivo,mime,tamanho,miniatura_path,url,inicio,fim,destaque,ordem,criado_em")
                .eq("ativo", true).or(`polo_id.is.null,polo_id.eq.${po.id}`).order("destaque", { ascending: false }).order("ordem").order("criado_em", { ascending: false }),
            db.from("mat_matriculas").select("id,numero,status,criado_em,pago_em,aluno,condicoes,polo_id,polo_estudo_id").or(`polo_id.eq.${po.id},polo_estudo_id.eq.${po.id}`).order("criado_em", { ascending: false }).limit(300),
            db.from("polo_comissoes").select("matricula_id,valor,status,pago_em,criado_em").eq("polo_id", po.id),
        ]);
        const porMat = new Map<string, { valor: number; status: string; pago_em: string | null }>();
        for (const c of (coms.data ?? []).filter((x: any) => x.status !== "cancelada") as any[]) {
            const a = porMat.get(c.matricula_id);
            const pior = (s1: string, s2: string) => ["a_conferir", "aprovada", "rejeitada", "paga"].find((k) => k === s1 || k === s2) ?? s1;
            porMat.set(c.matricula_id, a ? { valor: a.valor + Number(c.valor), status: pior(a.status, c.status), pago_em: a.pago_em ?? c.pago_em } : { valor: Number(c.valor), status: c.status, pago_em: c.pago_em });
        }
        const soma = (st: string) => (coms.data ?? []).filter((c: any) => c.status === st).reduce((a: number, c: any) => a + Number(c.valor), 0);
        return j({
            polo: { nome: po.nome, codigo: po.codigo, cidade: po.cidade, uf: po.uf, meta_mensal: po.meta_mensal, banner: po.site_capa_path, supervisor_nome: sup?.nome ?? null, supervisor_email: sup?.email ?? null, supervisor_whatsapp: sup?.whatsapp ?? null, supervisor_foto: sup?.foto ?? null },
            ofertas: (ofs.data ?? []).map((o: any) => ({ slug: o.slug, nome: o.nome, nivel: o.nivel, modalidade: o.modalidade, semestre: o.semestre_letivo, valor_parcela: o.valor_parcela, parcelas: o.num_parcelas })),
            materiais: (mats.data ?? []).filter((m: any) => (!m.inicio || m.inicio <= hoje) && (!m.fim || m.fim >= hoje)),
            vendas: (vendas.data ?? []).map((m: any) => ({
                numero: m.numero, status: m.status, criado_em: m.criado_em, pago_em: m.pago_em,
                aluno: primeiro(m.aluno?.nome), curso: m.condicoes?.oferta?.curso ?? "",
                papel: m.polo_id === po.id ? (!m.polo_estudo_id || m.polo_estudo_id === po.id ? "indicacao_e_estudo" : "indicacao") : "estudo",
                comissao: porMat.get(m.id) ?? null,
            })),
            resumo: { a_conferir: soma("a_conferir"), aprovada: soma("aprovada"), paga: soma("paga") },
        });
    } catch (e) {
        console.error("polo-publico:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
