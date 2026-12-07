// matricula-admin — gestão dos Pendentes da matrícula interna (JWT da equipe ou cron).
//   rodar                       (cron / admin) lembretes de carrinho abandonado; só envia se mat_config.lembretes_ativo
//   lembrete { id }             (equipe) envia agora o próximo lembrete àquela pessoa
//   confirmar_pagamento { id, forma }  (admin) baixa manual: matrícula ativa + conta do Portal + e-mail de boas-vindas
//   cancelar { id, motivo? }    (equipe) encerra uma matrícula em aberto
// O gateway de pagamento, quando existir, chama a mesma confirmarPagamento do _shared/matricula.ts.
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { identify, isAdmin, jsonRes } from "../_shared/ai.ts";
import { confirmarPagamento, ESPERA_HORAS, enviarLembrete, horarioOk } from "../_shared/matricula.ts";

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return jsonRes({}, 200);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const caller = await identify(req, db);
    const staff = !!caller && (caller.kind === "service" || ["admin", "agent", "secretaria", "coordenador"].includes((caller as any).role));
    if (!staff) return jsonRes({ error: "Sem permissão." }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "rodar");

    try {
        if (action === "rodar") {
            if (!isAdmin(caller)) return jsonRes({ error: "Só admin ou cron." }, 403);
            const { data: cfg } = await db.from("mat_config").select("*").eq("id", 1).single();
            if (!cfg.lembretes_ativo && !body.forcar) return jsonRes({ ok: true, ativo: false, enviados: 0 });
            if (!horarioOk() && !body.forcar) return jsonRes({ ok: true, fora_do_horario: true, enviados: 0 });
            const { data: abertas } = await db.from("mat_matriculas").select("*").in("status", ["aguardando_aceite", "aguardando_pagamento"]).limit(500);
            const agora = Date.now();
            let enviados = 0, expiradas = 0, falhas = 0;
            for (const m of abertas ?? []) {
                if (agora - new Date(m.criado_em).getTime() > cfg.expira_dias * 86400_000) {
                    await db.from("mat_matriculas").update({ status: "expirada", atualizado_em: new Date().toISOString() }).eq("id", m.id); expiradas++; continue;
                }
                if (m.lembretes >= cfg.max_lembretes) continue;
                const ref = new Date(m.ultimo_lembrete_em ?? m.atualizado_em).getTime();
                if (agora - ref < ESPERA_HORAS[Math.min(m.lembretes, ESPERA_HORAS.length - 1)] * 3600_000) continue;
                if (enviados >= 100) break;
                const r = await enviarLembrete(db, m);
                if (r.ok) enviados++; else falhas++;
            }
            return jsonRes({ ok: true, enviados, expiradas, falhas });
        }

        const id = String(body.id ?? "");
        if (action === "lembrete") {
            const { data: m } = await db.from("mat_matriculas").select("*").eq("id", id).in("status", ["aguardando_aceite", "aguardando_pagamento"]).maybeSingle();
            if (!m) return jsonRes({ error: "Matrícula não está em aberto." }, 404);
            const r = await enviarLembrete(db, m);
            return jsonRes(r, r.ok ? 200 : 502);
        }
        if (action === "confirmar_pagamento") {
            if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
            const r = await confirmarPagamento(db, id, String(body.forma ?? "manual").slice(0, 40));
            return jsonRes(r, r.ok ? 200 : 409);
        }
        if (action === "cancelar") {
            const { data, error } = await db.from("mat_matriculas").update({ status: "cancelada", cancelado_motivo: String(body.motivo ?? "").slice(0, 200) || null, atualizado_em: new Date().toISOString() })
                .eq("id", id).in("status", ["aguardando_aceite", "aguardando_pagamento"]).select("id");
            if (error || !data?.length) return jsonRes({ error: "Não foi possível cancelar." }, 409);
            return jsonRes({ ok: true });
        }
        return jsonRes({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("matricula-admin:", (e as Error).message);
        return jsonRes({ error: "Erro interno." }, 500);
    }
});
