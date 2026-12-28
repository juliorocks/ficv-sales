// vivaconnect-api — envio pelo VivaConnect (Z-PRO) + worker da fila.
//
// actions:
//   discover       { api_ref, api_token }    (admin)   → com a URL de integração + token, lista os
//                                                        canais do Z-PRO e diz a qual canal essa API pertence
//   test_channel   { channel_id }            (admin)   → testa o token e atualiza nome/número/status do Z-PRO
//   send_test      { channel_id, number, body } (admin) → envio avulso de teste
//   chat_context   { lead_id }               (staff)   → pro chat do lead: integração ligada? canais? número fixo?
//   list_meta_templates {}                   (staff)   → templates aprovados do número oficial, direto da Graph API da Meta
//   send           { lead_id, body?, media?, channel_id?, hsm_template_name?, hsm_placeholders?, hsm_language? } (staff) → mensagem do agente pelo CRM
//                    media = { url, type: images|sounds|videos|files, file_name }
//                    hsm_* = template aprovado (/template no Z-PRO) — hsm_placeholders é a lista de
//                    valores das variáveis do corpo, na mesma ordem dos {{n}}; hsm_language default pt_BR
//   message_status { lead_id, body? }        (staff)   → ack da mensagem nossa no Z-PRO (entregue/lida/missing)
//   media          { message_row_id }        (staff)   → busca no Z-PRO o link de uma mídia RECEBIDA
//   finish         { lead_id }               (staff)   → fecha o ticket no Z-PRO + lead → Finalizado
//   transfer       { lead_id, profile_id }   (staff)   → passa o lead pra outro agente do CRM
//   transfer_other_company { lead_id, destination_id } (staff) → manual: assunto não é da Faculdade
//                    (mesma ação que o Hub faz sozinho — move a fila no Z-PRO se o destino
//                    tiver zpro_queue_id, ou manda o número novo — e finaliza o lead aqui)
//   enqueue_first  { lead_id }               (staff)   → força a 1ª mensagem de um lead
//   process_outbox {}                        (service, cron 1/min)  → esvazia a fila
//   run_followups  {}                        (service, cron 15/min) → IA reengaja lead quieto após silêncio
//   run_followup_giveups {}                  (service, cron 15/min) → encerra sozinho quem esgotou tentativas + Xh sem responder
//   run_lead_followups {}                    (service, cron 5/min)  → dispara follow-up AGENDADO por humano vencido
//   sync_delivery_status {}                  (service, cron 1/min)  → atualiza ✓/✓✓/✓✓ azul das mensagens recentes
//
// Regras da fila:
//   - first_message (contato ativo, número Baileys): só dentro da janela de
//     horário, respeita intervalo mínimo por número e limite diário; sai pelo
//     canal gravado em leads.vivaconnect_channel_id no momento da criação do lead
//     (não muda durante a fila). DEPOIS que o lead responde, esse campo passa a
//     acompanhar o canal de CADA mensagem recebida (vivaconnect-webhook) — não fica
//     mais "preso" no primeiro canal (bug corrigido 29/09, ver comentário lá).
//   - student_reply / ai_reply / manual: resposta a quem falou com a gente —
//     sai na hora, sem janela nem limite.
//   - toda mensagem enviada é gravada em widechat_messages (provider
//     'vivaconnect'); o webhook ignora o eco.
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { corsHeaders, identify, isAdmin, isStaff, jsonRes } from "../_shared/ai.ts";
import { asList, fillTemplate, firstName, loadSettings, markHumanReplied, parseApiRef, toDiscovered, toZproNumber, validarTelefone, TICKET_TEMPLATE_CHANNEL_ID, TICKET_TEMPLATE_NAME, zpro, zproErr } from "../_shared/vivaconnect.ts";
import { type HubMsg, filaText, loadDestinations, planejar, redirectText } from "../_shared/hub.ts";
import { getSecret } from "../_shared/secrets.ts";
import { escHtml, leadReplyAddress, sendEmail } from "../_shared/email.ts";

const CH_COLS = "id, name, purpose, kind, phone, api_id, api_token, active, daily_limit, zpro_whatsapp_id, last_sent_at, zpro_type, zpro_hybrid_mode, send_via_channel_id";

// Respostas automáticas (IA / Hub / portal / 1ª mensagem) nunca saem pela API OFICIAL paga
// da Meta: número WABA só envia automático com o Modo Híbrido ativo no Z-PRO (decisão 26/09).
const AUTO_KINDS = new Set(["ai_reply", "hub_ask", "hub_redirect", "hub_forward", "student_reply", "first_message", "ticket_notice", "cobranca"]);
function hybridBlock(ch: any, kind: string): string | null {
    if (!AUTO_KINDS.has(kind)) return null;
    const isWaba = ch.zpro_type ? /waba|official|cloud/i.test(ch.zpro_type) : ch.kind === "waba" || ch.kind === "hybrid";
    if (!isWaba) return null;
    const mode = String(ch.zpro_hybrid_mode ?? "");
    if (mode && !/^(disabled|false|off|0)$/i.test(mode)) return null;
    // número de outra empresa do grupo declarado Híbrido: não manda webhook pra cá, então o modo nunca é "visto"
    if (!mode && ch.purpose === "grupo" && ch.kind === "hybrid") return null;
    return mode
        ? "Número oficial com o Modo Híbrido DESLIGADO no Z-PRO — resposta automática bloqueada pra não gerar custo Meta. Ative o Híbrido no canal."
        : "Modo do número oficial ainda não confirmado pelo Z-PRO (chega na 1ª mensagem recebida) — resposta automática bloqueada até confirmar o Híbrido.";
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false } });
    const caller = await identify(req, db);
    if (!isStaff(caller)) return jsonRes({ error: "Não autorizado." }, 401);

    try {
        const body = await req.json().catch(() => ({}));
        const action = body.action;
        const settings = await loadSettings(db);
        const createdBy = caller?.kind === "user" ? caller.id : null;

        if (action === "discover") {
            if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
            const ref = parseApiRef(body.api_ref);
            const token = String(body.api_token ?? "").trim();
            if (!ref.apiId || !token) return jsonRes({ error: "Cole a URL de integração (ou o ID) e o token." }, 400);
            const baseUrl = ref.baseUrl ?? settings.base_url;
            const d = await discover(baseUrl, { api_id: ref.apiId, api_token: token });
            if (!d.ok) return jsonRes({ error: d.error, raw: d.raw }, 400);
            return jsonRes({ ...d, api_id: ref.apiId, base_url: baseUrl });
        }

        if (action === "test_channel" || action === "send_test") {
            if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
            const { data: ch } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", body.channel_id).maybeSingle();
            if (!ch) return jsonRes({ error: "Canal não encontrado." }, 404);

            if (action === "test_channel") {
                const d = await discover(settings.base_url, ch);
                await markChannel(db, ch.id, d.ok, d.ok ? null : d.error);
                if (!d.ok) return jsonRes({ ok: false, error: d.error });
                const bound = d.channels.find((c) => c.id === d.bound_channel_id);
                const patch: Record<string, unknown> = { zpro_info: d.raw, updated_at: new Date().toISOString() };
                if (bound) {
                    patch.zpro_whatsapp_id = bound.id;
                    if (bound.number) patch.phone = bound.number;
                }
                await db.from("vivaconnect_channels").update(patch).eq("id", ch.id);
                return jsonRes({ ok: true, channel: bound ?? null, status: bound?.status ?? null });
            }

            const number = toZproNumber(body.number);
            if (!number || !body.body) return jsonRes({ error: "number e body obrigatórios." }, 400);
            const { data: row, error } = await db.from("vivaconnect_outbox").insert({
                channel_id: ch.id, kind: "manual", number, body: String(body.body), created_by: createdBy,
            }).select("*").single();
            if (error) return jsonRes({ error: error.message }, 500);
            return jsonRes(await sendRow(db, settings, row, ch));
        }

        if (action === "chat_context") {
            const leadId = Number(body.lead_id);
            const { data: lead } = await db.from("leads").select("vivaconnect_channel_id, vivaconnect_ticket_id").eq("id", leadId).maybeSingle();
            // canais de OUTRAS empresas do grupo (purpose 'grupo') nunca aparecem no chat dos leads
            // send_via_channel_id vai junto p/ o front saber que o envio real sai por outro canal
            // (ex.: oficial delegando pra Baileys) e não exigir janela de 24h à toa
            const { data: chans } = await db.from("vivaconnect_channels").select("id, name, kind, purpose, phone, send_via_channel_id").eq("active", true).neq("purpose", "grupo").order("id");
            return jsonRes({
                enabled: !!settings.enabled,
                channels: chans ?? [],
                lead_channel_id: lead?.vivaconnect_channel_id ?? null,
                ticket_id: lead?.vivaconnect_ticket_id ?? null,
            });
        }

        // Templates aprovados do número oficial, direto da Graph API da Meta — a API externa
        // do Z-PRO não tem endpoint de listagem, só de envio (13/10). Token é o "bmToken" que o
        // próprio Z-PRO guarda por número (achado via acesso direto ao banco de produção do
        // Z-PRO), colado no Vault como META_WABA_TOKEN_OFICIAL (Gestão > Integrações).
        if (action === "list_meta_templates") {
            const token = await getSecret("META_WABA_TOKEN_OFICIAL");
            if (!token) return jsonRes({ error: "Token da Meta não configurado (META_WABA_TOKEN_OFICIAL em Gestão > Integrações)." }, 400);
            // templates são por WABA: lista os do canal pedido (vivaconnect_channels.waba_id);
            // sem canal, cai no WABA oficial (CIDADE VIVA - OFICIAL)
            let wabaId = "1653396729814045";
            const chId = Number(body.channel_id) || null;
            if (chId) {
                const { data: chRow } = await db.from("vivaconnect_channels").select("waba_id").eq("id", chId).maybeSingle();
                if (chRow?.waba_id) wabaId = chRow.waba_id;
            }
            const r = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/message_templates?limit=100`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await r.json().catch(() => ({}));
            if (!r.ok) return jsonRes({ error: data?.error?.message ?? `Meta respondeu ${r.status}` }, 502);
            return jsonRes({ templates: data.data ?? [] });
        }

        // Lead que não tem WhatsApp (ou a janela de 24h fechou): responde pelo e-mail que ele
        // cadastrou. Resposta dele volta pro histórico (email-inbound, endereço lead-<id>-<sig>).
        // Conta como resposta humana (IA sai, lead sobe pra Em Contato), igual ao WhatsApp.
        if (action === "send_email") {
            const leadId = Number(body.lead_id);
            const text = String(body.body ?? "").trim();
            if (!leadId || !text) return jsonRes({ error: "lead_id e mensagem obrigatórios." }, 400);
            const { data: lead } = await db.from("leads").select("id, nome_completo, email").eq("id", leadId).maybeSingle();
            if (!lead) return jsonRes({ error: "Lead não encontrado." }, 404);
            const to = String(lead.email ?? "").trim();
            if (!to.includes("@")) return jsonRes({ error: "Lead sem e-mail cadastrado." }, 400);
            const replyTo = await leadReplyAddress(db, leadId);
            const senderName = createdBy
                ? ((await db.from("profiles").select("full_name").eq("id", createdBy).maybeSingle()).data?.full_name ?? null)
                : null;
            const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222">${escHtml(text).replace(/\n/g, "<br>")}</div>`;
            // e-mails anteriores da conversa: o novo entra na mesma conversa do Gmail/Outlook
            const { data: prev } = await db.from("widechat_messages").select("raw_data")
                .eq("lead_id", leadId).eq("provider", "email").eq("origin", "agent").order("created_at", { ascending: true }).limit(50);
            const references = (prev ?? []).map((m: { raw_data: { message_id_header?: string } | null }) => m.raw_data?.message_id_header).filter(Boolean) as string[];
            const messageId = `<lead-${leadId}-${crypto.randomUUID()}@email.ficv.edu.br>`;
            const r = await sendEmail(to, "Faculdade Internacional Cidade Viva", html, replyTo, { messageId, references });
            if (!r.ok) return jsonRes({ error: r.error }, 502);
            await db.from("widechat_messages").insert({
                lead_id: leadId, provider: "email", channel_id: null, origin: "agent", type: "text",
                message: text, message_id: `email-out-${r.id}`, sender_name: senderName,
                raw_data: { channel: "email", to, resend_id: r.id, reply_to: replyTo, message_id_header: messageId }, created_at: new Date().toISOString(),
            });
            if (createdBy) await markHumanReplied(db, leadId, "Agente respondeu por e-mail", createdBy);
            return jsonRes({ ok: true, to });
        }

        if (action === "send") {
            if (!settings.enabled) return jsonRes({ error: "A integração VivaConnect está desligada (Gestão > VivaConnect)." }, 400);
            const leadId = Number(body.lead_id);
            const text = String(body.body ?? "").trim();
            const media = body.media && body.media.url ? body.media : null;
            // Template (HSM) aprovado pela Meta — direto no corpo que o endpoint externo
            // /template do Z-PRO espera (é a Cloud API da Meta sendo repassada quase crua).
            const hsmName = String(body.hsm_template_name ?? "").trim();
            const hsmPlaceholders: string[] = Array.isArray(body.hsm_placeholders) ? body.hsm_placeholders.map(String) : [];
            const hsmLanguage = String(body.hsm_language ?? "").trim() || "pt_BR";
            const hsmComponents = hsmName && hsmPlaceholders.length
                ? [{ type: "body", parameters: hsmPlaceholders.map((v) => ({ type: "text", text: v })) }]
                : null;
            if (!leadId || (!text && !media && !hsmName)) return jsonRes({ error: "lead_id e mensagem (ou anexo, ou template) obrigatórios." }, 400);
            if (media && !["images", "sounds", "videos", "files"].includes(media.type)) return jsonRes({ error: "Tipo de mídia inválido." }, 400);
            const { data: lead } = await db.from("leads").select("id, telefone, vivaconnect_channel_id").eq("id", leadId).maybeSingle();
            if (!lead) return jsonRes({ error: "Lead não encontrado." }, 404);
            const tel = validarTelefone(lead.telefone);
            if (!tel.ok) return jsonRes({ error: `Telefone do lead inválido: ${tel.motivo} Corrija o número no cadastro do lead.` }, 400);
            const number = tel.number;
            // Template de marketing repetido para quem não respondeu faz a Meta recusar (131049) e piora a cada
            // tentativa; um template por contato a cada 24h, até o cliente responder.
            if (hsmName) {
                const suffix = String(lead.telefone ?? "").replace(/\D/g, "").slice(-8);
                let ids: unknown[] = [leadId];
                if (suffix.length === 8) {
                    const { data: same } = await db.from("leads").select("id").ilike("telefone", `%${suffix}%`).limit(20);
                    if (same?.length) ids = [...new Set([leadId, ...same.map((l: { id: unknown }) => l.id)])];
                }
                const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
                const { data: ultimo } = await db.from("vivaconnect_outbox").select("created_at, hsm_template_name")
                    .in("lead_id", ids).eq("kind", "manual").eq("status", "sent").not("hsm_template_name", "is", null)
                    .gte("created_at", desde).order("created_at", { ascending: false }).limit(1).maybeSingle();
                if (ultimo) {
                    const { data: resp } = await db.from("widechat_messages").select("id").in("lead_id", ids)
                        .eq("origin", "channel").neq("provider", "email").gt("created_at", ultimo.created_at).limit(1).maybeSingle();
                    if (!resp) {
                        const hora = new Date(ultimo.created_at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
                        return jsonRes({ error: `Já foi enviado o template "${ultimo.hsm_template_name}" a este contato às ${hora} e ele ainda não respondeu. Reenviar faz a Meta bloquear (limite de marketing). Aguarde a resposta ou tente depois de 24h.` }, 429);
                    }
                }
            }
            // channel_id explícito (o agente trocou de canal na mão, ex.: janela de 24h fechou
            // no WABA fixo — pedido do usuário 13/10, troca sempre liberada) tem prioridade
            // sobre o canal fixo do lead — achado ao vivo 14/10: send ignorava a troca manual
            // e insistia no canal fixo (WABA), batendo na trava de janela de novo mesmo depois
            // do agente escolher o Baileys. Sem escolha explícita, cai no fixo de sempre.
            const channelId = (Number(body.channel_id) || null) ?? lead.vivaconnect_channel_id
                ?? (await db.rpc("vivaconnect_pick_pool_channel")).data;
            if (!channelId) return jsonRes({ error: "Nenhum número do VivaConnect disponível (cadastre um canal ativo)." }, 400);
            const { data: ch } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", channelId).maybeSingle();
            if (!ch?.active) return jsonRes({ error: `Canal ${ch?.name ?? channelId} está desativado.` }, 400);
            // Janela de 24h da Meta (texto livre): o front já bloqueia isso (WideChatHistory.tsx,
            // canSendText), mas só no cliente — nada impedia essa action de aceitar um texto fora
            // da janela se chamada de outro jeito. Achado ao vivo 13/10: um texto saiu daqui sem
            // erro às 13:48 pro Grioprix (última resposta dele foi 11/10) e a Meta recusou a
            // entrega (131026/janela) só depois, sem avisar na hora do envio. Template (hsmName)
            // nunca precisa de janela aberta — é feito pra isso.
            if (!hsmName && !media && ch.kind === "waba") {
                // A tela junta as conversas de leads com o mesmo telefone; a trava precisa olhar os mesmos.
                const { data: me } = await db.from("leads").select("telefone").eq("id", leadId).maybeSingle();
                const suffix = String(me?.telefone ?? "").replace(/\D/g, "").slice(-8);
                let leadIds: unknown[] = [leadId];
                if (suffix.length === 8) {
                    const { data: same } = await db.from("leads").select("id").ilike("telefone", `%${suffix}%`).limit(20);
                    if (same?.length) leadIds = [...new Set([leadId, ...same.map((l: { id: unknown }) => l.id)])];
                }
                const { data: lastInbound } = await db.from("widechat_messages").select("created_at")
                    .in("lead_id", leadIds).eq("origin", "channel").neq("provider", "email")
                    .order("created_at", { ascending: false }).limit(1).maybeSingle();
                const windowOpen = !!lastInbound && (Date.now() - new Date(lastInbound.created_at).getTime()) < 24 * 3600 * 1000;
                if (!windowOpen) return jsonRes({ error: "Passaram 24h da última mensagem do cliente — só dá pra enviar um template aprovado." }, 400);
            }
            // Gestão > VivaConnect > "Quem atende cada canal": sem nenhuma linha pro agente
            // = sem restrição; com pelo menos 1 canal marcado, só pode enviar por eles.
            // Espelha o filtro do Kanban (KanbanBoard.tsx) — aqui é a trava de verdade.
            if (!isAdmin(caller) && createdBy) {
                const { data: myChannels } = await db.from("vivaconnect_agent_channels").select("channel_id").eq("profile_id", createdBy);
                if (myChannels?.length && !myChannels.some((r: { channel_id: number }) => r.channel_id === ch.id)) {
                    return jsonRes({ error: `Você não está apto a enviar pelo canal "${ch.name}" (Gestão > VivaConnect).` }, 403);
                }
            }
            const senderName = createdBy
                ? ((await db.from("profiles").select("full_name").eq("id", createdBy).maybeSingle()).data?.full_name ?? null)
                : null;
            const { data: row, error } = await db.from("vivaconnect_outbox").insert({
                lead_id: leadId, channel_id: ch.id, kind: "manual", number, body: text, created_by: createdBy,
                sender_name: senderName,
                ...(media ? { media_url: String(media.url), media_type: media.type, file_name: media.file_name ?? null } : {}),
                ...(hsmName ? { hsm_template_name: hsmName, hsm_language: hsmLanguage, hsm_components: hsmComponents } : {}),
            }).select("*").single();
            if (error) return jsonRes({ error: error.message }, 500);
            const res = await sendRow(db, settings, row, ch);
            // agente respondeu de verdade pelo CRM → IA sai desse lead, sobe pra "Em Contato" e
            // reivindica o lead pra esse agente se ainda tava sem atendente
            if (res.ok && createdBy) await markHumanReplied(db, leadId, "Agente respondeu pelo CRM", createdBy);
            return jsonRes(res, res.ok ? 200 : 502);
        }

        if (action === "message_status" || action === "media" || action === "finish" || action === "transfer_other_company") {
            let leadId = Number(body.lead_id) || null;
            let msgRow: any = null;
            if (action === "media") {
                msgRow = (await db.from("widechat_messages").select("id, lead_id, channel_id, session_id, message_id, media_url")
                    .eq("id", body.message_row_id).eq("provider", "vivaconnect").maybeSingle()).data;
                if (!msgRow) return jsonRes({ error: "Mensagem não encontrada." }, 404);
                if (msgRow.media_url) return jsonRes({ url: msgRow.media_url });
                leadId = msgRow.lead_id;
            }
            const { data: lead } = await db.from("leads").select("id, nome_completo, telefone, vivaconnect_channel_id, vivaconnect_ticket_id").eq("id", leadId).maybeSingle();
            if (!lead) return jsonRes({ error: "Lead não encontrado." }, 404);
            let chId = msgRow?.channel_id ?? lead.vivaconnect_channel_id;
            // message_status confere a entrega no MESMO canal que a mensagem realmente saiu —
            // com a troca manual de canal (pedido do usuário 13/10, ex.: Baileys em vez do WABA
            // fixo do lead), checar sempre o canal fixo olhava o ticket errado no Z-PRO e dava
            // "missing" pra mensagem que tinha sido entregue certinho (achado ao vivo 14/10).
            // ticketId da PRÓPRIA resposta do envio (raw_data.response.data.ticketId, gravado
            // na hora — ver "send" acima): um canal que o contato nunca falou por ele antes
            // (ex.: trocou pra Baileys agora mesmo) ganha um ticket NOVO lá, e /showticket por
            // número não encontra esse ticket recém-criado (testado ao vivo: 404
            // ERR_TICKET_NOT_FOUND mesmo minutos depois) — ticketFor() caía de volta no ticket
            // do canal fixo (errado) e sempre dava "missing".
            let ticketIdFromSend: string | null = null;
            if (action === "message_status" && !msgRow) {
                const since10 = new Date(Date.now() - 10 * 60_000).toISOString();
                const { data: recentSent } = await db.from("widechat_messages").select("channel_id, raw_data")
                    .eq("lead_id", leadId).eq("origin", "agent").not("channel_id", "is", null)
                    .gte("created_at", since10).order("created_at", { ascending: false }).limit(1).maybeSingle();
                if (recentSent?.channel_id) chId = recentSent.channel_id;
                const tid = recentSent?.raw_data?.response?.data?.ticketId;
                if (tid != null) ticketIdFromSend = String(tid);
            }
            const { data: ch } = chId ? await db.from("vivaconnect_channels").select(CH_COLS).eq("id", chId).maybeSingle() : { data: null };
            // "Finalizar" não exige canal — um lead que nunca teve conversa de WhatsApp de
            // verdade (ex.: só preencheu formulário) ainda precisa poder ser fechado
            // localmente no Kanban. message_status/media continuam exigindo (são sobre uma
            // conversa que já existe). Achado ao vivo 08/10: "Finalizar" travava com "Lead
            // sem número do VivaConnect" pra esses leads, sem jeito nenhum de fechar o card.
            if (!ch && action !== "finish") return jsonRes({ error: "Lead sem número do VivaConnect." }, 400);
            // ticket/mensagens de verdade moram no canal que REALMENTE manda (delegado, se houver)
            // — não no canal "dono" só porque é ele quem recebe (ver resolveExecChannel acima)
            const execCh = ch ? await resolveExecChannel(db, ch) : null;
            const ticketId = msgRow?.session_id ?? ticketIdFromSend ?? (execCh ? await ticketFor(settings, execCh, lead) : null);

            if (action === "finish") {
                if (ticketId && execCh) {
                    const r = await zpro(settings.base_url, execCh, "/updateticketinfo", { ticketId: Number(ticketId), status: "closed" });
                    if (!r.ok) return jsonRes({ error: zproErr(r.status, r.data) }, 502);
                }
                // mensagem de despedida (opcional, Gestão > VivaConnect) — sai igual um envio
                // manual: na hora, sem trava de janela/Meta (é a equipe finalizando de propósito).
                // Sem canal, não tem como mandar — só o fechamento local mesmo.
                if (ch && settings.farewell_message_enabled && String(settings.farewell_message_template ?? "").trim()) {
                    const number = toZproNumber(lead.telefone);
                    if (number) {
                        const nome = firstName(lead.nome_completo ?? "");
                        const body = fillTemplate(settings.farewell_message_template, { primeiro_nome: nome || "tudo bem", nome_virgula: nome ? `, ${nome}` : "" });
                        const { data: row } = await db.from("vivaconnect_outbox").insert({
                            lead_id: lead.id, channel_id: ch.id, kind: "farewell", number, body, created_by: createdBy,
                        }).select("*").single();
                        if (row) await sendRow(db, settings, row, ch);
                    }
                }
                const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();
                const now = new Date().toISOString();
                const who = createdBy ? (await db.from("profiles").select("full_name").eq("id", createdBy).maybeSingle()).data?.full_name : null;
                const note = `✅ Atendimento finalizado pelo painel${who ? ` (${who})` : ""}.`;
                if (fin) {
                    await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", lead.id);
                    await db.from("lead_notes").insert({ lead_id: lead.id, note, created_at: now });
                }
                return jsonRes({ ok: true, ticket_closed: !!ticketId });
            }

            // Transferência MANUAL pra outra empresa do grupo (Igreja/Escola/Fundação) — pedido
            // do usuário 09/10: hoje só a IA detecta isso sozinha (classify() em hub.ts); um
            // agente humano que perceber no meio da conversa "isso não é da Faculdade" não tinha
            // como fazer o mesmo encaminhamento pelo painel. Mesma ação de verdade que o Hub
            // dispara sozinho (hubRoute/checkOtherCompany): manda o aviso certo (fila do Z-PRO
            // ou número novo, conforme o destino) e finaliza o lead aqui.
            if (action === "transfer_other_company") {
                if (!ch) return jsonRes({ error: "Lead sem número do VivaConnect." }, 400);
                const destId = Number(body.destination_id);
                const { data: dest } = await db.from("vivaconnect_hub_destinations").select("*").eq("id", destId).eq("ativo", true).maybeSingle();
                if (!dest) return jsonRes({ error: "Empresa não encontrada ou desativada." }, 404);
                const number = toZproNumber(lead.telefone);
                if (!number) return jsonRes({ error: "Lead sem telefone válido." }, 400);
                const nome = firstName(lead.nome_completo ?? "");
                const aviso = dest.zpro_queue_id ? filaText(dest, nome) : redirectText(dest, nome);
                const { data: row } = await db.from("vivaconnect_outbox").insert({
                    lead_id: lead.id, channel_id: ch.id, kind: "hub_redirect", number, body: aviso, created_by: createdBy,
                }).select("*").single();
                if (row) await sendRow(db, settings, row, ch);
                if (dest.zpro_queue_id && ticketId && execCh) {
                    const r = await zpro(settings.base_url, execCh, "/updateticketinfo", { ticketId: Number(ticketId), queueId: dest.zpro_queue_id });
                    if (!r.ok) return jsonRes({ error: `Mensagem enviada, mas não consegui mover a fila no Z-PRO: ${zproErr(r.status, r.data)}` }, 502);
                }
                const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();
                const now = new Date().toISOString();
                const who = createdBy ? (await db.from("profiles").select("full_name").eq("id", createdBy).maybeSingle()).data?.full_name : null;
                const note = `🔀 Transferência manual para ${dest.nome}${who ? ` por ${who}` : ""}.`;
                if (fin) {
                    await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", lead.id);
                    await db.from("lead_notes").insert({ lead_id: lead.id, note, created_at: now });
                }
                await db.from("ai_lead_sessions").delete().eq("lead_id", lead.id);
                return jsonRes({ ok: true, empresa: dest.nome });
            }

            if (!ticketId) return jsonRes({ error: "Conversa ainda não tem ticket no Z-PRO." }, 404);
            const r = await zpro(settings.base_url, execCh, "/showAllMessages", { ticket: Number(ticketId) });
            if (!r.ok) return jsonRes({ error: zproErr(r.status, r.data) }, 502);
            const list = asList(r.data);

            if (action === "media") {
                const hit = list.find((x: any) => x.messageId === msgRow.message_id || x.id === msgRow.message_id);
                const raw = hit?.mediaUrl ?? hit?.storageUrl ?? null;
                if (!raw) return jsonRes({ url: null, pending: true });
                const zUrl = /^https?:\/\//i.test(raw) ? raw : `${settings.base_url.replace(/\/$/, "")}/${String(raw).replace(/^\//, "")}`;
                // o /public do Z-PRO só serve com Referer do painel dele (sem isso: 403 "Access denied")
                // → baixa aqui e guarda cópia no nosso bucket público (link permanente pro chat)
                const referer = settings.base_url.replace("://api.", "://chat.").replace(/\/?$/, "/");
                const f = await fetch(zUrl, { headers: { Referer: referer }, signal: AbortSignal.timeout(30000) });
                if (!f.ok) return jsonRes({ error: `Z-PRO não liberou a mídia (HTTP ${f.status}).` }, 502);
                const mime = f.headers.get("content-type")?.split(";")[0] || "application/octet-stream";
                const ext = (zUrl.split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? mime.split("/")[1] ?? "bin").toLowerCase();
                const path = `${msgRow.lead_id}/vc-${String(msgRow.message_id ?? msgRow.id).replace(/[^a-zA-Z0-9_-]/g, "")}.${ext}`;
                const { error: upErr } = await db.storage.from("widechat-attachments")
                    .upload(path, new Uint8Array(await f.arrayBuffer()), { contentType: mime, upsert: true });
                if (upErr) return jsonRes({ error: `Falha ao guardar a mídia: ${upErr.message}` }, 500);
                const url = db.storage.from("widechat-attachments").getPublicUrl(path).data.publicUrl;
                await db.from("widechat_messages").update({ media_url: url }).eq("id", msgRow.id);
                return jsonRes({ url });
            }

            // message_status: última mensagem NOSSA no ticket (ack 0 pendente · 1 servidor · 2 entregue · 3 lida · <0 erro)
            // com `body` (o que o agente acabou de mandar): procura ESSA mensagem nos últimos 10 min —
            // o Z-PRO responde "sucesso" até quando a mídia falha depois; se não aparecer → missing.
            // Achado ao vivo 06/10: `expected` é o texto PURO que o agente digitou, mas o que sai
            // de verdade pro Z-PRO é ASSINADO (sendRow: "*Nome do agente:*\n" + corpo — pedido do
            // usuário 29/09, pra aparecer quem respondeu) — a comparação exata nunca batia pra
            // NENHUM envio manual de um agente de verdade (só pros meus testes via service role,
            // sem sender_name, que não assina). unsign() tira esse prefixo antes de comparar.
            const unsign = (s: string) => s.replace(/^\*[^*\n]{1,80}:\*\n/, "");
            // template: o Z-PRO grava "Template API: <nome>." no lugar do texto preenchido (13/10)
            const expected = body.template_name
                ? `Template API: ${String(body.template_name).trim()}.`
                : typeof body.body === "string" ? body.body.trim() : null;
            const since = new Date(Date.now() - 10 * 60_000).toISOString();
            // Mídia sem legenda (áudio, arquivo) manda body vazio, e o Z-PRO guarda outro conteúdo pra
            // ela: nesse caso confere só a janela de tempo (achado ao vivo 05/11: áudio entregue
            // aparecia como "não apareceu no WhatsApp").
            const mine = list.filter((x: any) => x.fromMe && !String(x.body ?? "").startsWith("*System:*"))
                .filter((x: any) => expected == null
                    || (expected === "" ? String(x.createdAt) >= since
                        : unsign(String(x.body ?? "")).trim() === expected && String(x.createdAt) >= since))
                .sort((a: any, b: any) => String(a.createdAt).localeCompare(String(b.createdAt)));
            const last = mine[mine.length - 1];
            if (!last) return jsonRes({ last: expected != null ? { status: "missing" } : null });
            const ack = Number(last.ack ?? 0);
            return jsonRes({
                last: {
                    ack, body: last.body, created_at: last.createdAt, error: last.statusError ?? null,
                    status: ack < 0 || last.status === "error" ? "failed" : ack >= 3 ? "read" : ack === 2 ? "delivered" : ack === 1 ? "sent" : "pending",
                },
            });
        }

        if (action === "transfer") {
            const leadId = Number(body.lead_id);
            const { data: to } = await db.from("profiles").select("id, full_name").eq("id", body.profile_id).maybeSingle();
            if (!leadId || !to) return jsonRes({ error: "Lead ou agente inválido." }, 400);
            const now = new Date().toISOString();
            const who = createdBy ? (await db.from("profiles").select("full_name").eq("id", createdBy).maybeSingle()).data?.full_name : null;
            const note = `🔀 Conversa transferida para ${to.full_name}${who ? ` por ${who}` : ""}.`;
            const { error } = await db.from("leads").update({ assigned_to_id: to.id, updated_at: now }).eq("id", leadId);
            if (error) return jsonRes({ error: error.message }, 500);
            await db.from("lead_notes").insert({ lead_id: leadId, note, created_at: now });
            return jsonRes({ ok: true, to: to.full_name });
        }

        if (action === "enqueue_first") {
            const leadId = Number(body.lead_id);
            const { data: lead } = await db.from("leads")
                .select("id, nome_completo, telefone, vivaconnect_channel_id, courses:curso_interesse(name)").eq("id", leadId).maybeSingle();
            if (!lead) return jsonRes({ error: "Lead não encontrado." }, 404);
            const number = toZproNumber(lead.telefone);
            if (!number) return jsonRes({ error: "Lead sem telefone válido." }, 400);
            const curso = (lead as any).courses?.name as string | undefined;
            const first = String(lead.nome_completo ?? "").trim().split(/\s+/)[0] ?? "";
            const msg = settings.first_message_template
                .replaceAll("{primeiro_nome}", first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "tudo bem")
                .replaceAll("{curso_trecho}", curso ? ` no curso de ${curso}` : "")
                .replaceAll("{curso}", curso ?? "");
            const { data: row, error } = await db.from("vivaconnect_outbox").insert({
                lead_id: leadId, channel_id: lead.vivaconnect_channel_id, kind: "first_message", number, body: msg, created_by: createdBy,
            }).select("id").single();
            if (error) return jsonRes({ error: error.code === "23505" ? "Esse lead já tem 1ª mensagem na fila/enviada." : error.message }, 400);
            return jsonRes({ ok: true, outbox_id: row.id });
        }

        // Simulador do Hub do Grupo: roda a triagem numa conversa de mentira, sem enviar nada
        //   { mensagens: ["oi", "quero ser membro"], nome?: "Maria" }
        if (action === "hub_simulate") {
            if (!isAdmin(caller)) return jsonRes({ error: "Só admin." }, 403);
            const falas: string[] = (body.mensagens ?? []).map((x: unknown) => String(x ?? "").trim()).filter(Boolean).slice(0, 8);
            if (!falas.length) return jsonRes({ error: "Escreva ao menos uma mensagem." }, 400);
            const dests = await loadDestinations(db);
            let sessao: any = null;
            const passos: any[] = [];
            for (const texto of falas) {
                if (sessao?.status === "faculdade") { passos.push({ fala: texto, acao: "faculdade", motivo: "já está no atendimento da Faculdade" }); continue; }
                const plano = await planejar(db, { settings, dests, sessao, texto, nome: body.nome ?? null });
                const now = new Date().toISOString();
                const msgs: HubMsg[] = [...(sessao?.messages ?? []), { de: "contato", texto, em: now }];
                if (plano.acao === "perguntar") { msgs.push({ de: "hub", texto: plano.texto, em: now }); sessao = { status: "perguntando", menus: (sessao?.menus ?? 0) + 1, destination_id: null, redirected_at: null, messages: msgs }; }
                else if (plano.acao === "encaminhar" || plano.acao === "encaminhar_fila") { sessao = { status: "encaminhado", menus: sessao?.menus ?? 0, destination_id: plano.destino.id, redirected_at: now, messages: msgs }; }
                else if (plano.acao === "faculdade") { sessao = { ...(sessao ?? {}), status: "faculdade", messages: msgs }; }
                else sessao = { ...(sessao ?? { status: "perguntando", menus: 0, destination_id: null, redirected_at: null }), messages: msgs };
                passos.push({
                    fala: texto, acao: plano.acao, motivo: plano.motivo,
                    destino: "destino" in plano ? `${plano.destino.emoji} ${plano.destino.nome}` : null,
                    confianca: "confianca" in plano ? plano.confianca : null,
                    metodo: "metodo" in plano ? plano.metodo : null,
                    envia: plano.acao === "perguntar" ? plano.texto : plano.acao === "encaminhar" ? plano.redirect : plano.acao === "encaminhar_fila" ? plano.aviso : null,
                    avisa_empresa: plano.acao === "encaminhar" ? plano.forward : null,
                });
            }
            return jsonRes({ passos, destinos_ativos: dests.map((d) => `${d.emoji} ${d.nome}`) });
        }

        if (action === "process_outbox") {
            if (caller?.kind !== "service") return jsonRes({ error: "Só o cron." }, 403);
            return jsonRes(await processOutbox(db, settings));
        }

        if (action === "run_followups") {
            if (caller?.kind !== "service") return jsonRes({ error: "Só o cron." }, 403);
            return jsonRes(await runFollowups(db, settings));
        }

        if (action === "run_followup_giveups") {
            if (caller?.kind !== "service") return jsonRes({ error: "Só o cron." }, 403);
            return jsonRes(await runFollowupGiveups(db, settings));
        }

        // Follow-up AGENDADO por um humano (checkbox "Enviar mensagem automaticamente",
        // Gestão > lembrete "Retornar em") — pedido do usuário 29/09. Diferente do
        // "run_followups" acima (reengajamento automático da IA por silêncio): aqui é uma
        // tarefa que o próprio atendente marcou, com nota. Só dispara pra lead do VivaConnect
        // (WideChat depende de credencial pessoal do agente logado — não dá pra automatizar
        // sem alguém logado, ver comentário em runLeadFollowups); WideChat só ganha um aviso.
        if (action === "run_lead_followups") {
            if (caller?.kind !== "service") return jsonRes({ error: "Só o cron." }, 403);
            return jsonRes(await runLeadFollowups(db, settings));
        }

        // Tracinhos de confirmação (✓/✓✓/✓✓ azul) no chat, iguais ao WhatsApp — pedido do
        // usuário 13/10. Confere no Z-PRO o ack de quem ainda não chegou a um status final
        // (read/failed) e grava em widechat_messages.delivery_status pro front pintar.
        if (action === "sync_delivery_status") {
            if (caller?.kind !== "service") return jsonRes({ error: "Só o cron." }, 403);
            return jsonRes(await syncDeliveryStatus(db, settings));
        }

        return jsonRes({ error: `Ação desconhecida: ${action}` }, 400);
    } catch (e) {
        console.error("vivaconnect-api:", e);
        return jsonRes({ error: (e as Error).message }, 500);
    }
});

async function markChannel(db: any, id: number, ok: boolean, err: string | null, sent = false) {
    const now = new Date().toISOString();
    await db.from("vivaconnect_channels").update({
        ...(ok ? { last_ok_at: now } : { last_error: err, last_error_at: now }),
        ...(sent ? { last_sent_at: now } : {}),
        updated_at: now,
    }).eq("id", id);
}

// "Enviar por" (Gestão > VivaConnect): QUALQUER chamada à API do Z-PRO pra esse canal (não só
// envio — também checar status da mensagem, buscar o ticket, fechar o atendimento) sai pelo
// canal delegado (normalmente a Baileys vinculada de verdade) quando send_via_channel_id está
// configurado — a gente decide o caminho, não confia na Coexistência do Z-PRO escolher sozinha
// (28/09: não dava pra confirmar qual caminho ele usava). `ch` continua sendo o canal "dono"
// pra tudo o resto (histórico, lead fixo, limites/contadores do pool); só a chamada HTTP de
// verdade usa o canal resolvido aqui. Receber fica sempre no oficial.
// Achado ao vivo 06/10: resolver só no envio (sendRow) não bastava — message_status/finish
// continuavam checando o ticket no canal OFICIAL (onde a mensagem nunca chegou, foi a Baileys
// quem mandou) e davam "a mensagem não apareceu no WhatsApp" pra mensagem que, na verdade, saiu
// certinha pelo canal delegado.
async function resolveExecChannel(db: any, ch: any): Promise<any> {
    if (!ch.send_via_channel_id) return ch;
    const { data: via } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", ch.send_via_channel_id).maybeSingle();
    return via?.active ? via : ch;
}

/** Cron (1/min): confere no Z-PRO o ack de mensagens NOSSAS ainda sem status final
 *  (read/failed) e grava delivery_status — o front pinta ✓/✓✓/✓✓ azul em cima disso. */
async function syncDeliveryStatus(db: any, settings: any) {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    // "delivery_status NOT IN (...)" em SQL vira NULL (não true) pra linha com status NULL —
    // excluiria do filtro exatamente as mensagens mais comuns (ainda sem nenhuma checagem).
    // .or() com "is.null" explícito evita essa armadilha.
    const { data: pending } = await db.from("widechat_messages")
        .select("id, lead_id, channel_id, delivery_status, created_at, raw_data")
        .eq("provider", "vivaconnect").in("origin", ["agent", "auto"])
        .or("delivery_status.is.null,delivery_status.eq.sent,delivery_status.eq.delivered")
        .gte("created_at", since).order("created_at", { ascending: false }).limit(300);
    if (!pending?.length) return { checked: 0, updated: 0 };

    // o Z-PRO não devolve o id da mensagem na resposta do envio — não dá pra casar por id.
    // vivaconnect_outbox (via raw_data.outbox_id) tem o texto REAL que foi mandado (ou o
    // nome do template); casa pelo mesmo texto que message_status já usa na checagem avulsa,
    // com o horário mais próximo pra desempatar reenvios idênticos.
    const outboxIds = [...new Set(pending.map((p: any) => p.raw_data?.outbox_id).filter((v: any) => v != null))];
    const { data: outboxRows } = outboxIds.length
        ? await db.from("vivaconnect_outbox").select("id, hsm_template_name, body").in("id", outboxIds)
        : { data: [] };
    const outboxById = new Map((outboxRows ?? []).map((o: any) => [o.id, o]));

    const chanIds = [...new Set(pending.map((p: any) => p.channel_id))];
    const leadIds = [...new Set(pending.map((p: any) => p.lead_id))];
    const [{ data: chans }, { data: leads }] = await Promise.all([
        db.from("vivaconnect_channels").select(CH_COLS).in("id", chanIds),
        db.from("leads").select("id, vivaconnect_ticket_id").in("id", leadIds),
    ]);
    const chanById = new Map((chans ?? []).map((c: any) => [c.id, c]));
    const ticketByLead = new Map((leads ?? []).map((l: any) => [l.id, l.vivaconnect_ticket_id]));
    const unsign = (s: string) => s.replace(/^\*[^*\n]{1,80}:\*\n/, "");

    const groups = new Map<string, any[]>();
    let skipped = 0;
    for (const row of pending) {
        const ticketId = ticketByLead.get(row.lead_id);
        const ob = outboxById.get(row.raw_data?.outbox_id);
        const expected = ob?.hsm_template_name ? `Template API: ${ob.hsm_template_name}.` : String(ob?.body ?? "").trim();
        if (!ticketId || !expected) { skipped++; continue; }
        const key = `${row.channel_id}:${ticketId}`;
        (groups.get(key) ?? groups.set(key, []).get(key)!).push({ ...row, expected });
    }

    let updated = 0;
    for (const rows of groups.values()) {
        const ch = chanById.get(rows[0].channel_id);
        if (!ch) continue;
        const execCh = await resolveExecChannel(db, ch);
        const ticketId = ticketByLead.get(rows[0].lead_id);
        const r = await zpro(settings.base_url, execCh, "/showAllMessages", { ticket: Number(ticketId) });
        if (!r.ok) continue;
        const list = asList(r.data).filter((x: any) => x.fromMe && !String(x.body ?? "").startsWith("*System:*"));
        for (const row of rows) {
            const candidates = list.filter((x: any) => unsign(String(x.body ?? "")).trim() === row.expected);
            if (!candidates.length) continue;
            const target = new Date(row.created_at).getTime();
            candidates.sort((a: any, b: any) =>
                Math.abs(new Date(a.createdAt).getTime() - target) - Math.abs(new Date(b.createdAt).getTime() - target));
            const hit = candidates[0];
            const ack = Number(hit.ack ?? 0);
            const status = ack < 0 || hit.status === "error" ? "failed" : ack >= 3 ? "read" : ack === 2 ? "delivered" : ack === 1 ? "sent" : null;
            if (!status || status === row.delivery_status) continue;
            await db.from("widechat_messages").update({
                delivery_status: status, delivery_error: status === "failed" ? JSON.stringify(hit.statusError ?? null) : null,
            }).eq("id", row.id);
            updated++;
        }
    }
    return { checked: pending.length, skipped, updated };
}

/** Envia UMA linha da fila (já com canal definido). Trava a linha com status 'sending'. */
/** Primeira mensagem automática que falhou de vez (ex.: Baileys desconectado): lead reengajado por formulário e parado em IA Atendendo
 *  (sem mensagem nossa e sem resposta dele) volta para a Entrada, mantendo o dono, para a equipe ver. 2026-12-28 (caso Van). */
async function devolverLeadSemPrimeiraMensagem(db: any, row: any, err: string) {
    try {
        const { data: lead } = await db.from("leads").select("id, stage_id").eq("id", row.lead_id).maybeSingle();
        const { data: ia } = await db.from("stages").select("id").ilike("name", "%ia atend%").maybeSingle();
        const { data: ent } = await db.from("stages").select("id").ilike("name", "entrada").maybeSingle();
        if (!lead || !ia || !ent || lead.stage_id !== ia.id) return;
        const { data: resp } = await db.from("widechat_messages").select("id").eq("lead_id", row.lead_id).eq("origin", "channel").eq("interno", false).gt("created_at", row.created_at).limit(1);
        if (resp?.length) return;
        const agora = new Date().toISOString();
        await db.from("leads").update({ stage_id: ent.id, stage_entry_date: agora, updated_at: agora }).eq("id", row.lead_id).eq("stage_id", ia.id);
        await db.from("lead_notes").insert({ lead_id: row.lead_id, note: `⚠️ A primeira mensagem da Vivi não saiu (${err}). Lead devolvido à Entrada para atendimento humano.`, created_at: agora });
    } catch (_) { /* não derruba o envio */ }
}

async function sendRow(db: any, settings: any, row: any, ch: any) {
    let execCh = await resolveExecChannel(db, ch);
    // a trava de custo Meta só faz sentido quando a chamada REALMENTE pode cair na API paga —
    // com canal delegado configurado, já sabemos que não vai (é a Baileys por baixo)
    const blocked = execCh.id === ch.id ? hybridBlock(ch, row.kind) : null;
    if (blocked) {
        await db.from("vivaconnect_outbox").update({ status: "failed", error: blocked }).eq("id", row.id).eq("status", "queued");
        await markChannel(db, ch.id, false, blocked);
        return { ok: false, error: blocked };
    }
    const { data: claimed } = await db.from("vivaconnect_outbox")
        .update({ status: "sending", channel_id: ch.id, attempts: (row.attempts ?? 0) + 1 })
        .eq("id", row.id).eq("status", "queued").select("id").maybeSingle();
    if (!claimed) return { ok: false, error: "linha já processada por outro worker" };

    const base = { number: row.number, externalKey: row.external_key };
    // Mensagem com `sender_name` conhecido sai ASSINADA pro cliente — mesmo padrão que o
    // painel nativo do Z-PRO já usa sozinho quando alguém responde por lá ("*Administrador*:\n
    // texto"); só que com o nome de quem realmente "assina" essa mensagem (pedido do usuário
    // 29/09: no WhatsApp do cliente as respostas da equipe apareciam sem nome nenhum, só o
    // texto puro). Não trava em kind='manual': o follow-up agendado por um humano (kind=
    // 'ai_reply', pra respeitar hybridBlock/AUTO_KINDS igual qualquer envio automático) também
    // grava `sender_name` do atendente responsável e precisa sair assinado como se fosse ele
    // continuando a conversa, mesmo sendo a IA quem escreveu o texto. `sender_name` só é
    // gravado de propósito nesses casos — nunca por acidente. Só o texto que sai pro Z-PRO
    // leva a assinatura — o histórico interno (`widechat_messages.message` logo abaixo)
    // continua com `row.body` puro, porque a tela já mostra o nome separado.
    const signedBody = row.sender_name && row.body
        ? `*${row.sender_name}:*\n${row.body}`
        : row.body;
    // Template (HSM): o corpo aprovado pela Meta não pode levar a assinatura "*Fulano:*\n"
    // (quebraria o texto exato que foi aprovado) — só as variáveis mudam, via `components`.
    const sendVia = (c: any, asVoice = true) => row.hsm_template_name
        ? zpro(settings.base_url, c, "/template", {
            number: row.number,
            templateData: {
                messaging_product: "whatsapp", to: row.number, type: "template",
                template: {
                    name: row.hsm_template_name,
                    language: { code: row.hsm_language || "pt_BR" },
                    ...(row.hsm_components ? { components: row.hsm_components } : {}),
                },
            },
            isClosed: false, validateNumber: false,
        })
        : row.media_type === "sounds" && row.media_url && asVoice
        ? zpro(settings.base_url, c, "/voice", { ...base, audio: row.media_url })
        : row.media_url
            ? zpro(settings.base_url, c, "/url", { ...base, mediaUrl: row.media_url, body: signedBody || row.file_name || "" })
            : zpro(settings.base_url, c, "", { ...base, body: signedBody });
    let r = await sendVia(execCh);
    // /voice recusa alguns canais (ERR_CHANNEL_NOT_SUPPORTED, achado 13/10 no FICV 2 — o mesmo
    // áudio saiu lá em 09/10). Nesse caso manda o arquivo de áudio pelo /url, que já é o caminho
    // de imagem/arquivo e aceita o mesmo mp3 — chega como anexo de áudio, não como nota de voz.
    if (!r.ok && row.media_type === "sounds" && row.media_url && /CHANNEL_NOT_SUPPORTED/i.test(zproErr(r.status, r.data))) {
        r = await sendVia(execCh, false);
    }
    // canal delegado (Baileys) desconectado no Z-PRO → cai automático pro canal OFICIAL do
    // próprio lead, pra não parar o atendimento (pedido do usuário 13/10)
    if (!r.ok && execCh.id !== ch.id && /NOT_INITIALIZED/i.test(zproErr(r.status, r.data))) {
        await markChannel(db, execCh.id, false, zproErr(r.status, r.data));
        execCh = ch;
        r = await sendVia(execCh);
    }
    const now = new Date().toISOString();
    if (!r.ok) {
        const err = zproErr(r.status, r.data);
        // número do CLIENTE sem WhatsApp/inválido (Z-PRO devolve 500 "reading 'jid'"): falha
        // do destino, não do canal — não tenta de novo nem pinta o número de vermelho
        // "exist" só conta quando fala de número/destinatário: "Template name does not exist" não é destinatário inválido
        const badRecipient = /jid|(number|phone|recipient|user).*not.*(exist|registered)|not.*(registered|on whatsapp)|invalid.*number|n[úu]mero inv/i.test(err);
        // aviso de chamado que saiu pela Baileys (texto livre) e falhou: reenvia pelo template
        // UTILITY aprovado no oficial — regra pedida 19/10, "tem que funcionar sempre". O
        // template e os valores ficam guardados em hsm_components desde o enfileiramento.
        if (!badRecipient && row.kind === "ticket_notice" && !row.hsm_template_name && row.hsm_components) {
            const { data: tpl } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", TICKET_TEMPLATE_CHANNEL_ID).maybeSingle();
            if (tpl?.active && tpl.id !== ch.id) {
                await markChannel(db, ch.id, false, err);
                await db.from("vivaconnect_outbox").update({
                    status: "queued", channel_id: tpl.id, hsm_template_name: TICKET_TEMPLATE_NAME,
                    hsm_language: row.hsm_language || "pt_BR", error: null, response: r.data, scheduled_at: now,
                }).eq("id", row.id);
                return await sendRow(db, settings, { ...row, status: "queued", channel_id: tpl.id, hsm_template_name: TICKET_TEMPLATE_NAME, hsm_language: row.hsm_language || "pt_BR" }, tpl);
            }
        }
        // erro de rede/5xx: volta pra fila (até 3 tentativas); 4xx: falha definitiva
        const retry = !badRecipient && (r.status === 0 || r.status >= 500) && (row.attempts ?? 0) + 1 < 3;
        await db.from("vivaconnect_outbox").update({
            status: retry ? "queued" : "failed", error: err, response: r.data,
            scheduled_at: retry ? new Date(Date.now() + 5 * 60_000).toISOString() : row.scheduled_at,
        }).eq("id", row.id);
        if (!retry && row.kind === "first_message" && row.lead_id) await devolverLeadSemPrimeiraMensagem(db, row, err);
        if (!badRecipient) {
            await markChannel(db, ch.id, false, err);
            if (execCh.id !== ch.id) await markChannel(db, execCh.id, false, err); // saúde da conexão que de fato tentou enviar
        }
        return { ok: false, error: badRecipient ? `Esse número não tem WhatsApp ou é inválido (${row.number}).` : err, retry };
    }

    await db.from("vivaconnect_outbox").update({ status: "sent", sent_at: now, response: r.data, error: null }).eq("id", row.id);
    await markChannel(db, ch.id, true, null, true);
    if (execCh.id !== ch.id) await markChannel(db, execCh.id, true, null, false);
    if (row.lead_id) {
        const d = r.data ?? {};
        const ticketId = d.ticket?.id ?? d.ticketId ?? d.message?.ticketId ?? null;
        await db.from("widechat_messages").insert({
            lead_id: row.lead_id, provider: "vivaconnect", channel_id: ch.id,
            session_id: ticketId != null ? String(ticketId) : null,
            message_id: String(d.message?.id ?? d.messageId ?? d.id ?? row.external_key),
            type: row.media_type ?? "text", message: row.body, media_url: row.media_url ?? null,
            sender_name: row.sender_name ?? null,
            origin: row.kind === "manual" ? "agent" : "auto",
            raw_data: { outbox_id: row.id, kind: row.kind, response: d }, created_at: now,
        });
        // lead fica fixo no primeiro número que falou com ele
        await db.from("leads").update({ vivaconnect_channel_id: ch.id }).eq("id", row.lead_id).is("vivaconnect_channel_id", null);
        await db.from("leads").update({
            updated_at: now, ...(ticketId != null ? { vivaconnect_ticket_id: String(ticketId) } : {}),
        }).eq("id", row.lead_id);
    }
    return { ok: true, outbox_id: row.id, response: r.data };
}

/** Ticket ATUAL do lead no Z-PRO (showticket pelo número — ticket fechado vira outro);
 *  se o Z-PRO não achar, usa o último gravado. */
async function ticketFor(settings: any, ch: any, lead: any): Promise<string | null> {
    const number = toZproNumber(lead.telefone);
    if (number) {
        const r = await zpro(settings.base_url, ch, "/showticket", { number });
        const t = r.ok ? (Array.isArray(r.data?.data) ? r.data.data[0] : r.data?.data) : null;
        if (t?.id != null) return String(t.id);
    }
    return lead.vivaconnect_ticket_id ? String(lead.vivaconnect_ticket_id) : null;
}

/** listChannels + getAllSessionApis: canais do tenant e a qual canal essa API está ligada. */
async function discover(baseUrl: string, ch: { api_id: string; api_token: string }) {
    const [lc, apis] = await Promise.all([zpro(baseUrl, ch, "/listChannels"), zpro(baseUrl, ch, "/getAllSessionApis")]);
    const raw = { listChannels: lc.data, getAllSessionApis: apis.data, fetched_at: new Date().toISOString() };
    if (!lc.ok) {
        const msg = lc.status === 401 || lc.status === 403 ? "Token recusado pelo Z-PRO (confira se copiou o token completo)."
            : lc.status === 404 ? "API não encontrada — confira a URL de integração." : zproErr(lc.status, lc.data);
        return { ok: false as const, error: msg, raw, channels: [], bound_channel_id: null };
    }
    const channels = asList(lc.data).map(toDiscovered).filter((c) => c.id);
    const me = asList(apis.data).find((a: any) => String(a.id ?? a.apiId ?? a.uuid ?? "") === ch.api_id);
    let bound = me ? String(me.sessionId ?? me.whatsappId ?? me.channelId ?? "") || null : null;
    if (!bound && channels.length === 1) bound = channels[0].id;
    return { ok: true as const, error: null, raw, channels, bound_channel_id: bound };
}

function spHour(): number {
    return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date()));
}

/** Follow-up automático (29/09, cron vivaconnect-ai-followups, a cada 15 min): lead que ficou
 *  quieto depois da IA falar algo recebe UMA mensagem de reengajamento, escrita na hora
 *  pelo ai-agent com base no histórico — não um texto fixo. Janela de horário PRÓPRIA
 *  (ai_agent_settings.followup_window_*, ajustável em Gestão > IA de Atendimento — pedido do
 *  usuário 30/09: mensagens saindo de madrugada, 03:30/07:45; o gate antigo usava
 *  vivaconnect_settings.send_window_start/end, que está 0-24 = sem restrição nenhuma, então
 *  não segurava nada de verdade). Candidatos vêm de ai_followup_candidates() (SQL — já filtra
 *  sessão ativa, silêncio mínimo, limite de tentativas). */
async function runFollowups(db: any, settings: any) {
    if (!settings.enabled) return { skipped: "integração desligada" };
    // Bug real (achado 29/09): followup_enabled/followup_after_hours/followup_max_count
    // moram em ai_agent_settings (migration 20260929180000), não em vivaconnect_settings —
    // `settings` aqui é SEMPRE vivaconnect_settings (`loadSettings`, carregado no topo do
    // handler). `settings.followup_enabled` dava sempre `undefined`, então esta função
    // nunca rodou de verdade desde que foi criada (confirmado: followup_count/
    // last_followup_at zerados/nulos em TODAS as sessões ativas). Carrega ai_agent_settings
    // à parte, igual runLeadFollowups/scheduled_followup já fazem.
    const { data: ai } = await db.from("ai_agent_settings").select("*").eq("id", 1).single();
    if (!ai?.followup_enabled) return { skipped: "follow-up desligado" };
    const hour = spHour();
    if (!(hour >= ai.followup_window_start && hour < ai.followup_window_end)) return { skipped: "fora da janela de horário do follow-up" };

    const { data: candidates, error: candErr } = await db.rpc("ai_followup_candidates", {
        p_after_hours: ai.followup_after_hours, p_max_count: ai.followup_max_count,
    });
    if (candErr) return { error: candErr.message };
    const out = { sent: 0, failed: 0, skipped: 0, details: [] as string[] };

    for (const c of candidates ?? []) {
        const number = toZproNumber(c.telefone);
        let chId: number | null = c.vivaconnect_channel_id;
        if (!chId) chId = (await db.rpc("vivaconnect_pick_pool_channel")).data ?? null;
        if (!number || !chId) { out.skipped++; out.details.push(`lead #${c.lead_id}: sem número/canal`); continue; }
        const { data: ch } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", chId).maybeSingle();
        if (!ch?.active) { out.skipped++; out.details.push(`lead #${c.lead_id}: canal inativo`); continue; }

        const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-agent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
            // attempt/max_attempts: pedido do usuário 13/10 — os follow-ups seguidos
            // ficavam repetindo basicamente a mesma pergunta; com o número da tentativa
            // a IA varia a abordagem e, na última, já avisa que vai encerrar (ver ai-agent).
            body: JSON.stringify({ action: "followup", lead_id: c.lead_id, attempt: c.followup_count + 1, max_attempts: ai.followup_max_count }),
            signal: AbortSignal.timeout(30000),
        });
        const res = await r.json().catch(() => ({}));
        if (!r.ok || res.skipped || !res.reply) { out.skipped++; out.details.push(`lead #${c.lead_id}: ${res.reason ?? res.error ?? "sem resposta"}`); continue; }

        const { data: row } = await db.from("vivaconnect_outbox").insert({
            lead_id: c.lead_id, channel_id: ch.id, kind: "ai_reply", number, body: res.reply,
        }).select("*").single();
        const sendRes = row ? await sendRow(db, settings, row, ch) : { ok: false, error: "falha ao enfileirar" };
        const now = new Date().toISOString();
        await db.from("ai_lead_sessions").update({ followup_count: c.followup_count + 1, last_followup_at: now, updated_at: now }).eq("lead_id", c.lead_id);
        if (sendRes.ok) {
            out.sent++;
            // Pedido do usuário 14/12: a última tentativa já avisa "vou encerrar"; encerra logo
            // depois do envio (antes esperava followup_giveup_hours e o lead ficava em IA Atendendo).
            if (c.followup_count + 1 >= ai.followup_max_count) {
                const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();
                if (ch.active && c.vivaconnect_ticket_id) {
                    const execCh = await resolveExecChannel(db, ch);
                    const z = await zpro(settings.base_url, execCh, "/updateticketinfo", { ticketId: Number(c.vivaconnect_ticket_id), status: "closed" });
                    if (!z.ok) out.details.push(`lead #${c.lead_id}: fechar ticket falhou (${zproErr(z.status, z.data)}), seguindo assim mesmo`);
                }
                await db.from("ai_lead_sessions").update({
                    status: "handed_off", updated_at: now, handed_off_at: now,
                    handoff_reason: "Última tentativa de reengajamento enviada (aviso de encerramento) — encerrado automaticamente",
                }).eq("lead_id", c.lead_id);
                if (fin) {
                    await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", c.lead_id);
                    await db.from("lead_notes").insert({ lead_id: c.lead_id, created_at: now, note: `🔒 Encerrado automaticamente logo após a última tentativa de reengajamento da IA (${ai.followup_max_count} de ${ai.followup_max_count}).` });
                }
            }
        } else { out.failed++; out.details.push(`lead #${c.lead_id}: ${sendRes.error}`); }
    }
    return out;
}

/** Pedido do usuário 29/09: depois de esgotar as tentativas de reengajamento
 * (followup_max_count) e passar followup_giveup_hours (padrão 24h) sem o lead responder,
 * encerra sozinho — mesma mensagem de despedida padrão do botão "Finalizar" manual
 * (vivaconnect_settings.farewell_message_*), fecha o ticket no Z-PRO (best-effort, não
 * bloqueia o resto se falhar), move pra Finalizado e tira a IA do lead (handed_off, pra
 * não tentar de novo se ele responder dias depois com um "oi" solto). */
async function runFollowupGiveups(db: any, settings: any) {
    const { data: ai } = await db.from("ai_agent_settings").select("*").eq("id", 1).single();
    if (!ai?.followup_giveup_enabled) return { skipped: "encerramento automático desligado" };
    // mesma janela do reengajamento (ver runFollowups) — a despedida também é uma mensagem
    // de verdade pro WhatsApp do lead, não é só um "encerrar por dentro" (achado ao vivo
    // 30/09: essa função não tinha NENHUM gate de horário, mandava a qualquer hora).
    const hour = spHour();
    if (!(hour >= ai.followup_window_start && hour < ai.followup_window_end)) return { skipped: "fora da janela de horário do follow-up" };

    const { data: candidates, error: candErr } = await db.rpc("ai_followup_giveup_candidates", {
        p_giveup_hours: ai.followup_giveup_hours, p_max_count: ai.followup_max_count,
    });
    if (candErr) return { error: candErr.message };
    const out = { finished: 0, failed: 0, skipped: 0, details: [] as string[] };
    const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();

    for (const c of candidates ?? []) {
        const now = new Date().toISOString();
        const chId: number | null = c.vivaconnect_channel_id ?? (await db.rpc("vivaconnect_pick_pool_channel")).data ?? null;
        const ch = chId ? (await db.from("vivaconnect_channels").select(CH_COLS).eq("id", chId).maybeSingle()).data : null;
        const execCh = ch ? await resolveExecChannel(db, ch) : null;

        if (ch?.active && c.vivaconnect_ticket_id) {
            const r = await zpro(settings.base_url, execCh, "/updateticketinfo", { ticketId: Number(c.vivaconnect_ticket_id), status: "closed" });
            if (!r.ok) out.details.push(`lead #${c.lead_id}: fechar ticket falhou (${zproErr(r.status, r.data)}), seguindo assim mesmo`);
        }
        if (ch?.active && settings.farewell_message_enabled && String(settings.farewell_message_template ?? "").trim()) {
            const number = toZproNumber(c.telefone);
            if (number) {
                const nome = firstName(c.nome_completo ?? "");
                const body = fillTemplate(settings.farewell_message_template, { primeiro_nome: nome || "tudo bem", nome_virgula: nome ? `, ${nome}` : "" });
                const { data: row } = await db.from("vivaconnect_outbox").insert({ lead_id: c.lead_id, channel_id: ch.id, kind: "farewell", number, body }).select("*").single();
                if (row) await sendRow(db, settings, row, ch);
            }
        }
        await db.from("ai_lead_sessions").update({
            status: "handed_off", updated_at: now, handed_off_at: now,
            handoff_reason: `Sem resposta do lead ${ai.followup_giveup_hours}h após a última tentativa de reengajamento — encerrado automaticamente`,
        }).eq("lead_id", c.lead_id);
        if (fin) {
            await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", c.lead_id);
            await db.from("lead_notes").insert({ lead_id: c.lead_id, created_at: now, note: `🔒 Encerrado automaticamente — ${ai.followup_giveup_hours}h sem resposta após ${ai.followup_max_count} tentativa(s) de reengajamento da IA.` });
        }
        out.finished++;
    }
    return out;
}

/** Follow-up AGENDADO por um humano ("Retornar em", checkbox "Enviar mensagem
 * automaticamente") — pedido do usuário 29/09. A Vivi escreve a retomada com base na nota
 * do atendente (ação "scheduled_followup" do ai-agent) e o texto sai ASSINADO com o nome do
 * responsável (sendRow assina qualquer envio com `sender_name`, não só kind='manual') —
 * pro cliente parecer que é o próprio atendente continuando a conversa, não um robô.
 * kind='ai_reply' de propósito (não 'manual'): respeita hybridBlock/AUTO_KINDS e a
 * delegação "Enviar automáticos por" igual qualquer outro envio automático — isto é um
 * disparo do CRON, não um humano de verdade clicando enviar, mesmo saindo assinado como um. */
async function runLeadFollowups(db: any, settings: any) {
    const { data: dues, error } = await db.from("lead_followups")
        .select("id, lead_id, note, assigned_to, assignee:profiles!lead_followups_assigned_to_fkey(full_name)")
        .eq("status", "pending").eq("auto_send", true).not("lead_id", "is", null)
        .lte("due_at", new Date().toISOString()).limit(20);
    if (error) return { error: error.message };
    const out = { sent: 0, skipped: 0, failed: 0, details: [] as string[] };
    const now = () => new Date().toISOString();

    for (const f of dues ?? []) {
        const { data: lead } = await db.from("leads").select("id, telefone, vivaconnect_channel_id").eq("id", f.lead_id).maybeSingle();
        if (!lead) { out.skipped++; continue; }
        // WideChat depende de login PESSOAL do agente que está mandando (widechat-api resolve
        // a credencial pelo `who.id` de quem chamou) — um cron sem ninguém logado não tem como
        // autenticar como o responsável. Só avisa no lead, não marca como enviado, deixa
        // pendente pro humano mandar na mão (não silencia o follow-up).
        if (!lead.vivaconnect_channel_id) {
            await db.from("lead_notes").insert({
                lead_id: f.lead_id, created_at: now(),
                note: `⏰ Follow-up venceu${f.note ? ` ("${f.note}")` : ""}, mas este lead é do WideChat — envio automático ainda não dá aqui (depende do login do atendente). Responda manualmente, por favor.`,
            });
            out.skipped++; out.details.push(`followup #${f.id}: lead WideChat, avisado`);
            continue;
        }
        const number = toZproNumber(lead.telefone);
        if (!number) { out.skipped++; out.details.push(`followup #${f.id}: lead sem telefone válido`); continue; }
        const { data: ch } = await db.from("vivaconnect_channels").select(CH_COLS).eq("id", lead.vivaconnect_channel_id).maybeSingle();
        if (!ch?.active) { out.skipped++; out.details.push(`followup #${f.id}: canal inativo`); continue; }

        const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-agent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
            body: JSON.stringify({ action: "scheduled_followup", lead_id: f.lead_id, note: f.note }),
            signal: AbortSignal.timeout(30000),
        });
        const res = await r.json().catch(() => ({}));
        if (!r.ok || !res.reply) { out.failed++; out.details.push(`followup #${f.id}: ${res.error ?? res.reason ?? "sem resposta"}`); continue; }

        const senderName = (f.assignee as any)?.full_name ?? null;
        const { data: row } = await db.from("vivaconnect_outbox").insert({
            lead_id: f.lead_id, channel_id: ch.id, kind: "ai_reply", number, body: res.reply,
            sender_name: senderName, created_by: f.assigned_to ?? null,
        }).select("*").single();
        const sendRes = row ? await sendRow(db, settings, row, ch) : { ok: false, error: "falha ao enfileirar" };
        if (sendRes.ok) {
            const ts = now();
            await db.from("lead_followups").update({ status: "done", completed_at: ts, auto_sent_at: ts }).eq("id", f.id);
            await db.from("lead_notes").insert({
                lead_id: f.lead_id, created_at: ts,
                note: `🔔 Follow-up automático enviado${senderName ? ` (assinado como ${senderName})` : ""}: "${res.reply}"`,
            });
            // Nota interna NA PRÓPRIA CONVERSA (pedido do usuário 01/10: "com o tempo a gente
            // esquece dos atendimentos" — quer a referência ali, não só na aba Histórico onde o
            // lead_notes acima já cai). Mesmo mecanismo da nota manual (widechat_messages.
            // interno=true, ver [[project_lead_internal_notes]]) — nunca sai pro cliente, fica
            // intercalada logo depois da mensagem de verdade (created_at > ts do sendRow, que já
            // rodou e gravou a mensagem real antes desta linha). raw_data.followup_id é o que a
            // tela usa pra virar um link clicável até o card do follow-up (ver LeadFollowupPanel).
            await db.from("widechat_messages").insert({
                lead_id: f.lead_id, provider: "vivaconnect", channel_id: ch.id,
                type: "text", origin: "agent", interno: true,
                message: `🤖📅 Mensagem enviada automaticamente pelo Follow-up agendado${f.note ? ` — "${f.note}"` : ""}${senderName ? ` (responsável: ${senderName})` : ""}.`,
                raw_data: { kind: "followup_auto", followup_id: f.id },
                created_at: ts,
            });
            out.sent++;
        } else {
            out.failed++; out.details.push(`followup #${f.id}: ${sendRes.error}`);
        }
    }
    return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function processOutbox(db: any, settings: any) {
    if (!settings.enabled) return { skipped: "integração desligada" };
    const inWindow = (() => { const h = spHour(); return h >= settings.send_window_start && h < settings.send_window_end; })();

    const { data: rows } = await db.from("vivaconnect_outbox").select("*")
        .eq("status", "queued").lte("scheduled_at", new Date().toISOString())
        .order("scheduled_at").limit(30);
    const { data: chans } = await db.from("vivaconnect_channels").select(CH_COLS).eq("active", true);
    const byId = new Map<number, any>((chans ?? []).map((c: any) => [c.id, c]));
    const usedThisRun = new Set<number>(); // no máximo 1 first_message por número por execução
    const out = { sent: 0, failed: 0, waiting: 0, details: [] as string[] };

    // pausa curta entre bolhas da MESMA resposta (mesmo lead, mesma leva de ai_reply) — sem
    // isso saíam quase simultâneas, parecendo disparo de robô em vez de alguém digitando
    // (29/09, pedido do usuário: "sistema realmente inteligente"). Só entre mensagens
    // CONSECUTIVAS do mesmo lead — não atrasa leads diferentes na mesma leva do cron.
    let prevReplyLeadId: number | null = null;

    for (const row of rows ?? []) {
        if (row.kind === "ai_reply" && row.lead_id && row.lead_id === prevReplyLeadId) await sleep(1500);
        prevReplyLeadId = row.kind === "ai_reply" ? row.lead_id : null;

        const automatic = row.kind === "first_message";
        if (automatic && (!settings.first_message_enabled || !inWindow)) { out.waiting++; continue; }

        let chId: number | null = row.channel_id;
        if (!chId && automatic) chId = (await db.rpc("vivaconnect_pick_pool_channel")).data ?? null;
        const ch = chId ? byId.get(chId) : null;
        if (!ch) { out.waiting++; out.details.push(`#${row.id}: sem número disponível`); continue; }

        if (automatic) {
            if (usedThisRun.has(ch.id)) { out.waiting++; continue; }
            const last = ch.last_sent_at ? new Date(ch.last_sent_at).getTime() : 0;
            if (Date.now() - last < settings.min_interval_seconds * 1000) { out.waiting++; continue; }
            const { data: h } = await db.from("vivaconnect_channel_health").select("first_sent_today, daily_limit").eq("id", ch.id).single();
            if (h && h.first_sent_today >= h.daily_limit) { out.waiting++; out.details.push(`#${row.id}: ${ch.name} no limite diário`); continue; }
            usedThisRun.add(ch.id);
        }

        const res = await sendRow(db, settings, row, ch);
        if (res.ok) { out.sent++; ch.last_sent_at = new Date().toISOString(); }
        else { out.failed++; out.details.push(`#${row.id}: ${res.error}`); }
    }
    return out;
}
