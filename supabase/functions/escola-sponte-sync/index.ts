import { serve } from "https://deno.land/std@0.177.1/http/server.ts";
import { corsHeaders, json } from "../_shared/escola/cors.ts";
import { supabaseAdmin } from "../_shared/escola/supabase-admin.ts";
import { quem, ehEquipe, ehAdmin, ehCron } from "../_shared/escola/acesso.ts";
import {
    soapCall,
    extractAll,
    extractFirst,
    hasSoapFault,
    parseBrDate,
    parseBrNumber,
    type SponteCredentials,
} from "../_shared/escola/sponte-client.ts";

export const config = { maxDuration: 300 };

async function upsertChunked(db: ReturnType<typeof supabaseAdmin>, table: string, rows: unknown[], onConflict: string) {
    let count = 0;
    for (let i = 0; i < rows.length; i += 500) {
        const batch = rows.slice(i, i + 500);
        const { error } = await db.from(table).upsert(batch, { onConflict });
        if (error) throw new Error(`${table}: ${error.message}`);
        count += batch.length;
    }
    return count;
}

async function syncMatriculas(db: ReturnType<typeof supabaseAdmin>, creds: SponteCredentials, startDate: string, endDate: string) {
    const start = startDate.replace(/-/g, "/");
    const end = endDate.replace(/-/g, "/");
    const now = new Date().toISOString();

    const xml = await soapCall("GetMatriculas", creds, `<sParametrosBusca>DataMatricula=${start} e ${end}</sParametrosBusca>`);
    const fault = hasSoapFault(xml);
    if (fault) throw new Error(fault);

    const rows = extractAll(xml, "wsMatricula")
        .filter((r) => extractFirst(r, "ContratoID") !== "0")
        .map((r) => ({
            contrato_id: parseInt(extractFirst(r, "ContratoID")) || 0,
            aluno_id: parseInt(extractFirst(r, "AlunoID")) || 0,
            aluno: extractFirst(r, "Aluno") || null,
            turma_id: parseInt(extractFirst(r, "TurmaID")) || null,
            nome_turma: extractFirst(r, "NomeTurma") || null,
            nome_curso: extractFirst(r, "NomeCurso") || null,
            curso_id: extractFirst(r, "CursoID") || null,
            situacao_id: parseInt(extractFirst(r, "SituacaoID")) || null,
            situacao: extractFirst(r, "Situacao") || null,
            data_matricula: parseBrDate(extractFirst(r, "DataMatricula")),
            data_inicio: parseBrDate(extractFirst(r, "DataInicio")),
            data_termino: parseBrDate(extractFirst(r, "DataTermino")),
            data_encerramento: parseBrDate(extractFirst(r, "DataEncerramento")),
            contratante: extractFirst(r, "Contratante") || null,
            numero_contrato: extractFirst(r, "NumeroContrato") || null,
            financeiro_lancado: extractFirst(r, "FinanceiroLancado") || null,
            nome_matriz_curricular: extractFirst(r, "NomeMatrizCurricular") || null,
            tipo_contrato_id: parseInt(extractFirst(r, "TipoContratoID")) || null,
            synced_at: now,
        }))
        .filter((r) => r.contrato_id > 0);

    const synced = await upsertChunked(db, "sponte_matriculas", rows, "contrato_id");
    return { synced };
}

// `campo` define a janela da busca: DataPagamento traz só parcelas quitadas no período;
// DataVencimento traz também as pendentes e canceladas que vencem no período.
async function syncParcelas(
    db: ReturnType<typeof supabaseAdmin>,
    creds: SponteCredentials,
    startDate: string,
    endDate: string,
    campo: "DataPagamento" | "DataVencimento" = "DataPagamento",
) {
    const now = new Date().toISOString();

    // Sponte limita a busca de parcelas a janelas de ~6 meses.
    const chunks: { start: string; end: string }[] = [];
    const cursor = new Date(startDate + "T12:00:00");
    const last = new Date(endDate + "T12:00:00");
    while (cursor <= last) {
        const chunkStart = cursor.toISOString().split("T")[0];
        cursor.setMonth(cursor.getMonth() + 6);
        cursor.setDate(0);
        const chunkEnd = cursor < last ? cursor.toISOString().split("T")[0] : endDate;
        chunks.push({ start: chunkStart, end: chunkEnd });
        cursor.setDate(cursor.getDate() + 1);
    }

    let totalSynced = 0;
    for (const chunk of chunks) {
        const start = chunk.start.replace(/-/g, "/");
        const end = chunk.end.replace(/-/g, "/");
        const xml = await soapCall("GetParcelas", creds, `<sParametrosBusca>${campo}=${start} e ${end}</sParametrosBusca>`);
        const fault = hasSoapFault(xml);
        if (fault) throw new Error(fault);

        const rows = extractAll(xml, "wsParcela")
            .filter((r) => extractFirst(r, "ContaReceberID") !== "0")
            .map((r) => ({
                conta_receber_id: parseInt(extractFirst(r, "ContaReceberID")) || 0,
                numero_parcela: extractFirst(r, "NumeroParcela") || "0",
                aluno_id: parseInt(extractFirst(r, "AlunoID")) || null,
                situacao_parcela: extractFirst(r, "SituacaoParcela") || null,
                data_pagamento: parseBrDate(extractFirst(r, "DataPagamento")),
                vencimento: parseBrDate(extractFirst(r, "Vencimento")),
                valor_parcela: parseBrNumber(extractFirst(r, "ValorParcela")),
                valor_pago: parseBrNumber(extractFirst(r, "ValorPago")),
                forma_cobranca: extractFirst(r, "FormaCobranca") || null,
                categoria: extractFirst(r, "Categoria") || null,
                categoria_id: parseInt(extractFirst(r, "CategoriaID")) || null,
                bolsa_associada: extractFirst(r, "BolsaAssociada") || null,
                sacado: extractFirst(r, "Sacado") || null,
                conta_creditar: extractFirst(r, "ContaCreditar") || null,
                synced_at: now,
            }))
            .filter((r) => r.conta_receber_id > 0);

        totalSynced += await upsertChunked(db, "sponte_parcelas", rows, "conta_receber_id,numero_parcela");
    }

    return { synced: totalSynced };
}

async function syncTurmas(db: ReturnType<typeof supabaseAdmin>, creds: SponteCredentials, anosLetivos: number[]) {
    const now = new Date().toISOString();
    let totalSynced = 0;

    for (const ano of anosLetivos) {
        const xml = await soapCall("GetTurmas", creds, `<sParametrosBusca>AnoLetivo=${ano}</sParametrosBusca>`);
        const fault = hasSoapFault(xml);
        if (fault) throw new Error(fault);

        const rows = extractAll(xml, "wsTurma")
            .filter((r) => extractFirst(r, "TurmaID") !== "0")
            .map((r) => ({
                turma_id: parseInt(extractFirst(r, "TurmaID")) || 0,
                nome: extractFirst(r, "Nome") || null,
                sigla: extractFirst(r, "Sigla") || null,
                situacao: extractFirst(r, "Situacao") || null,
                turno: extractFirst(r, "Turno") || null,
                curso_id: parseInt(extractFirst(r, "CursoID")) || null,
                curso: extractFirst(r, "Curso") || null,
                ano_letivo: parseInt(extractFirst(r, "AnoLetivo")) || null,
                data_inicio: parseBrDate(extractFirst(r, "DataInicio")),
                data_termino: parseBrDate(extractFirst(r, "DataTermino")),
                max_alunos: parseInt(extractFirst(r, "MaxAlunos")) || 0,
                vagas_ocupadas: parseInt(extractFirst(r, "VagasOcupadas")) || 0,
                matriz_curricular: extractFirst(r, "MatrizCurricular") || null,
                observacao: extractFirst(r, "Observacao") || null,
                horario: extractFirst(r, "Horario") || null,
                professor_regente: extractFirst(r, "ProfessorRegente") || null,
                synced_at: now,
            }))
            .filter((r) => r.turma_id > 0);

        totalSynced += await upsertChunked(db, "sponte_turmas", rows, "turma_id");
    }

    return { synced: totalSynced, anosLetivos };
}

serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

    const db = supabaseAdmin();
    if (!(await ehCron(req, db)) && !ehEquipe(await quem(req, db))) return json({ ok: false, error: "Sem acesso." }, 403);

    try {
        const body = await req.json().catch(() => ({}));
        const now = new Date();
        const year = now.getFullYear();
        const mode: "full" | "matriculas" | "parcelas" | "turmas" = body.mode ?? "full";
        const anosLetivos: number[] = body.anos_letivos ?? [year, year + 1, year + 2];
        // Padrão: últimos 3 dias (sync incremental leve o bastante para rodar dentro do limite da Edge Function).
        // Para backfill de período maior, chame com start_date/end_date explícitos.
        const defaultStart = new Date(now);
        defaultStart.setDate(defaultStart.getDate() - 3);
        const startDate = body.start_date ?? defaultStart.toISOString().slice(0, 10);
        const endDate = body.end_date ?? now.toISOString().slice(0, 10);

        const { data: integration, error: fetchError } = await db
            .from("integrations")
            .select("status, credentials")
            .eq("provider", "sponte")
            .single();
        if (fetchError) throw new Error(fetchError.message);

        const creds = integration?.credentials as SponteCredentials | null;
        if (integration?.status !== "connected" || !creds?.codigo_cliente || !creds?.token) {
            return json({ ok: false, error: "Sponte não está conectado. Configure a integração antes de sincronizar." }, 400);
        }

        const result: Record<string, unknown> = { mode, startDate, endDate, year };
        if (mode === "matriculas" || mode === "full") {
            result.matriculas = await syncMatriculas(db, creds, startDate, endDate);
        }
        if (mode === "parcelas" || mode === "full") {
            result.parcelas = await syncParcelas(db, creds, startDate, endDate, body.by === "vencimento" ? "DataVencimento" : "DataPagamento");
        }
        if (mode === "turmas" || mode === "full") {
            result.turmas = await syncTurmas(db, creds, anosLetivos);
        }

        await db
            .from("integrations")
            .update({ last_sync_at: new Date().toISOString(), last_sync_status: "success", last_error: null })
            .eq("provider", "sponte");

        return json({ ok: true, ...result });
    } catch (error) {
        const message = (error as Error).message;
        await db
            .from("integrations")
            .update({ last_sync_at: new Date().toISOString(), last_sync_status: "error", last_error: message })
            .eq("provider", "sponte");
        return json({ ok: false, error: message }, 500);
    }
});
