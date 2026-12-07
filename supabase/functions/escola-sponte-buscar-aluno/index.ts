import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";
import { quem, ehEquipe, ehAdmin, ehCron } from "../_shared/escola/acesso.ts";
import { soapCall, hasSoapFault, extractAll, extractFirst, type SponteCredentials } from "../_shared/escola/sponte-client.ts";

// Busca alunos no Sponte pelo nome e devolve os dados usados na solicitação de
// transferência (RA, turma, responsável financeiro e telefone). Só leitura.
// body: { nome: string }
serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    try {
        const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
        const db = supabaseAdmin();
        const { data: { user }, error: userError } = await db.auth.getUser(jwt);
        if (userError || !user) return json({ ok: false, error: "Não autenticado." }, 401);
        if (!ehEquipe(await quem(req, db))) return json({ ok: false, error: "Sem acesso." }, 403);

        const body = await req.json().catch(() => ({}));
        const nome = String(body.nome ?? "").trim();
        const ra = String(body.ra ?? "").trim();
        if (!ra && nome.length < 3) return json({ ok: true, alunos: [] });

        const { data, error } = await db.from("integrations").select("credentials").eq("provider", "sponte").single();
        if (error) throw new Error(error.message);
        const creds = data?.credentials as SponteCredentials;

        // Busca por RA (campo RA; NumeroMatricula é o mesmo número para os alunos atuais).
        let alunosXml = "";
        let criterio = "";
        if (ra) {
            for (const campo of ["RA", "NumeroMatricula"]) {
                alunosXml = await soapCall("GetAlunos", creds, `<sParametrosBusca>${campo}=${ra}</sParametrosBusca>`);
                if (hasSoapFault(alunosXml)) return json({ ok: false, error: hasSoapFault(alunosXml) }, 502);
                criterio = campo;
                if (extractAll(alunosXml, "wsAluno").some((a) => extractFirst(a, "AlunoID") !== "0")) break;
            }
        } else {
            alunosXml = await soapCall("GetAlunos", creds, `<sParametrosBusca>Nome=${nome}</sParametrosBusca>`);
            criterio = "Nome";
        }
        const fault = hasSoapFault(alunosXml);
        if (fault) return json({ ok: false, error: fault }, 502);

        const alunos = extractAll(alunosXml, "wsAluno")
            .filter((a) => extractFirst(a, "AlunoID") !== "0")
            .slice(0, 10)
            .map((a) => ({
                aluno_id: parseInt(extractFirst(a, "AlunoID")) || 0,
                nome: extractFirst(a, "Nome").trim(),
                ra: extractFirst(a, "RA") || extractFirst(a, "NumeroMatricula") || "",
                situacao: extractFirst(a, "Situacao") || "",
                responsavel_financeiro_id: parseInt(extractFirst(a, "ResponsavelFinanceiroID")) || 0,
            }));

        // Responsável financeiro (nome e telefone) — uma chamada por aluno encontrado.
        const enriquecidos = await Promise.all(
            alunos.map(async (al) => {
                let responsavel_nome = "";
                let telefone = "";
                if (al.responsavel_financeiro_id > 0) {
                    const respXml = await soapCall(
                        "GetResponsaveis",
                        creds,
                        `<sParametrosBusca>ResponsavelID=${al.responsavel_financeiro_id}</sParametrosBusca>`,
                    );
                    responsavel_nome = extractFirst(respXml, "Nome").trim();
                    telefone = extractFirst(respXml, "Celular") || extractFirst(respXml, "Telefone");
                }
                return { ...al, responsavel_nome, telefone: telefone.trim() };
            }),
        );

        return json({ ok: true, criterio, alunos: enriquecidos });
    } catch (error) {
        return json({ ok: false, error: (error as Error).message }, 500);
    }
});
