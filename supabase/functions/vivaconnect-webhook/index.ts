// vivaconnect-webhook — recebe o webhook de mensagens do Z-PRO (VivaConnect).
//
// URL cadastrada na API do canal no painel do Z-PRO:
//   https://<proj>.supabase.co/functions/v1/vivaconnect-webhook?secret=<vivaconnect_settings.webhook_secret>&channel=<vivaconnect_channels.id>
//
// 1. Sempre grava o payload BRUTO (vivaconnect_webhook_logs) — o schema não é
//    documentado, é daqui que se ajusta o parseWebhook.
// 2. Com vivaconnect_settings.enabled = false, para por aí (modo "só escuta").
// 3. Ligado: casa/cria o lead pelo telefone, grava a mensagem em
//    widechat_messages (provider='vivaconnect') e:
//    - mensagem do NOSSO lado que não saiu da fila (agente digitou no painel do
//      Z-PRO) → trava a IA daquele lead (IA nunca reentra);
//    - canal oficial + aluno (Sponte) → resposta com link do portal (fila);
//    - não-aluno num canal com "IA responde" marcado (vivaconnect_channels.ai_enabled) → IA responde (fila).
// 4. Canal com "Hub do Grupo" (vivaconnect_channels.hub_enabled — o número antigo do Grupo
//    Cidade Viva): contato NOVO (sem lead, não-aluno) passa antes pela triagem (_shared/hub.ts):
//    Faculdade segue o fluxo acima; outra empresa recebe o número novo; sem assunto claro →
//    a IA pergunta de forma natural (nunca um menu numerado).
import { createClient } from "npm:@supabase/supabase-js@2.47.10";
import { advanceAiStage, fillTemplate, findLeadByPhone, firstName, loadSettings, markAiHandedOff, markHumanReplied, moveToEntradaFromAiAttending, parseWebhook, toZproNumber, zpro, zproErr } from "../_shared/vivaconnect.ts";
import { getSecret } from "../_shared/secrets.ts";
import { abrirAtendimentoDoAluno } from "../_shared/atendimentoAuto.ts";
import { portalUrl } from "../_shared/email.ts";
import { type HubMsg, loadDestinations, planejar } from "../_shared/hub.ts";

// Bots de IA embutidos do Z-PRO que vêm LIGADOS por padrão em ticket novo
// (ex.: chatgptStatus:true sem chave → nota "Falha na resposta automática").
// Quem responde é a NOSSA IA — desligamos no ticket pra nunca ter 2 bots.
// Typebot/chatflow (menus) ficam como estão.
const ZPRO_AI_FLAGS = ["chatgptStatus", "difyStatus", "dialogflowStatus", "n8nStatus"];

// ── trava: evita ping-pong infinito com OUTRO sistema automático do outro lado ──────
// (pedido do usuário 29/09: "não responder outra IA que entrar em contato com a gente").
// Dois sinais, cada um já basta sozinho:
//   1. a ÚLTIMA fala do "lead" bate com frase típica de autoresponder/bot (fora do
//      horário, "retornaremos em breve", away message, etc.);
//   2. as 2 últimas respostas do "lead" chegaram em MENOS de 5s depois da NOSSA
//      mensagem anterior — ninguém lê e digita uma resposta de verdade tão rápido,
//      2 vezes seguidas; bot sim.
// Ação: marca handed_off (a IA já sai da conversa) + nota no lead, pra um humano dar
// uma olhada — nunca apaga o lead nem o histórico, só para de alimentar o loop.
const AUTORESPONDER_RX = /mensagem\s+autom[aá]tica|resposta\s+autom[aá]tica|fora\s+do\s+hor[aá]rio\s+de\s+atendimento|recebemos\s+(o\s+)?(seu|sua)\s+(contato|mensagem).{0,60}(retornaremos|em\s+breve)|no\s+momento\s+n[aã]o\s+(posso|podemos)\s+(atender|responder)|estou\s+ausente|ausente\s+no\s+momento|away\s+message|out\s+of\s+office|this\s+is\s+an?\s+automat(ed|ic)\s+(reply|response|message)|i.?m\s+currently\s+(away|unavailable)/i;
function detectAutomatedPeer(hist: { origin: string; message: string | null; created_at: string }[]): string | null {
    const lastChannel = hist.find((h) => h.origin === "channel" && h.message); // hist vem DESC
    if (lastChannel?.message && AUTORESPONDER_RX.test(lastChannel.message)) {
        return "a última mensagem do lead parece resposta automática de outro sistema (texto padrão de autoresponder)";
    }
    const asc = [...hist].reverse();
    let fastStreak = 0;
    for (let i = 1; i < asc.length; i++) {
        if (asc[i].origin === "channel" && asc[i - 1].origin !== "channel") {
            const gapMs = new Date(asc[i].created_at).getTime() - new Date(asc[i - 1].created_at).getTime();
            fastStreak = gapMs >= 0 && gapMs < 5000 ? fastStreak + 1 : 0;
            if (fastStreak >= 2) return "as últimas respostas chegaram rápido demais pra ser gente digitando (possível outro bot do outro lado)";
        }
    }
    return null;
}

const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const VIVACONNECT_SOURCE = "WhatsApp (VivaConnect)";

Deno.serve(async (req) => {
    if (req.method !== "POST") return j({ ok: true }); // alguns painéis testam a URL com GET
    const url = new URL(req.url);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false } });

    const settings = await loadSettings(db);
    if (url.searchParams.get("secret") !== settings.webhook_secret) return j({ error: "secret inválido" }, 401);

    const reqChannel = Number(url.searchParams.get("channel")) || null;
    const { data: ch } = reqChannel
        ? await db.from("vivaconnect_channels").select("id, name, purpose, kind, zpro_whatsapp_id, ai_enabled, hub_enabled, zpro_type, zpro_hybrid_mode").eq("id", reqChannel).maybeSingle()
        : { data: null };
    const raw = await req.text();
    let payload: any;
    try { payload = JSON.parse(raw); } catch { payload = { _raw: raw }; }

    const { data: log, error: logErr } = await db.from("vivaconnect_webhook_logs")
        .insert({ channel_id: ch?.id ?? null, payload }).select("id").single();
    if (logErr) console.error("vivaconnect-webhook log:", logErr.message);
    const done = async (outcome: string, leadId: number | null = null) => {
        if (log?.id) await db.from("vivaconnect_webhook_logs").update({ outcome, lead_id: leadId }).eq("id", log.id);
        return j({ ok: true, outcome });
    };

    try {
        if (!settings.enabled) return await done(ch ? "logged:integração desligada" : `logged:integração desligada; canal desconhecido (?channel=${reqChannel ?? "faltando"})`);

        if (!ch) return await done(`ignored:canal desconhecido (?channel=${reqChannel ?? "faltando"})`);
        // canal "modo captura" (Instagram, 30/09) — o payload bruto já foi gravado acima
        // (vivaconnect_webhook_logs); NÃO tenta processar como WhatsApp: o formato real da
        // mensagem do Instagram no Z-PRO nunca foi visto (não tem número de telefone pra
        // casar/criar lead), então parseWebhook/findLeadByPhone/etc. daria resultado
        // imprevisível. Este log bruto é justamente o material pra adaptar o parser depois.
        if (ch.kind === "instagram") return await done("logged:instagram (modo captura — parser ainda não suporta)");
        // número de OUTRA empresa do grupo (só usado pelo Hub pra avisar): nunca vira lead da Faculdade
        if (ch.purpose === "grupo") return await done("ignored:canal de outra empresa do grupo");

        // Ticket já está numa fila do Z-PRO de OUTRA empresa do grupo (ex.: Igreja, roteada
        // pelo Hub — 09/10) — a equipe de lá atende direto pelo painel do Z-PRO; a gente
        // nunca mais entra nessa conversa (sem lead, sem IA), nem quando o contato escreve
        // de novo dias depois. Olha o queueId DE VERDADE do ticket, não o nosso histórico de
        // roteamento — reflete o estado atual no Z-PRO mesmo que um humano de lá tenha
        // mudado a fila manualmente, sem depender de IA/classificação de novo a cada mensagem.
        const ticketQueueId = payload?.ticket?.queueId ?? payload?.contact?.queueId ?? null;
        if (ticketQueueId != null) {
            const outrasFilas = await loadDestinations(db);
            if (outrasFilas.some((d) => !d.is_self && d.zpro_queue_id === Number(ticketQueueId))) {
                // Se o contato já era lead nosso com IA ativa (follow-up automático), a IA sai
                // agora: senão o cron seguia mandando mensagem da Vivi dentro do ticket da Igreja.
                const numero = payload?.ticket?.contact?.number ?? payload?.contact?.number ?? null;
                const ld = await findLeadByPhone(db, numero);
                if (ld) {
                    const { data: sess } = await db.from("ai_lead_sessions").select("status").eq("lead_id", ld.id).maybeSingle();
                    if (sess?.status === "active") {
                        await markAiHandedOff(db, ld.id, "Ticket movido para a fila de outra empresa do grupo no Z-PRO");
                        await db.from("lead_notes").insert({ lead_id: ld.id, created_at: new Date().toISOString(), note: "🔒 IA encerrada: o ticket está na fila de outra empresa do grupo (ex.: Igreja) no Z-PRO." });
                    }
                }
                return await done("ignored:fila de outra empresa do grupo no Z-PRO");
            }
        }

        const m = parseWebhook(payload);
        if (!m) return await done("ignored:sem mensagem reconhecível");
        if (m.event && m.event !== "message") return await done(`ignored:evento ${m.event}`);
        if (m.ignorable) return await done("ignored:reação/edição/sistema");
        if (m.isGroup) return await done("ignored:grupo");
        if (!m.number) return await done("ignored:sem número");
        // Lista de bloqueio (Gestão > VivaConnect ou excluir lead com "bloquear número"):
        // ignora ANTES de criar/reabrir lead — excluir o card sozinho não impede uma
        // mensagem nova de criar outro do zero (achado ao vivo 08/10, número do Hub do
        // Grupo da própria FICV num loop bot-contra-bot).
        const blockedNumber = toZproNumber(m.number) ?? m.number;
        const { data: blocked } = await db.from("vivaconnect_blocked_numbers").select("number").eq("number", blockedNumber).maybeSingle();
        if (blocked) return await done("ignored:número bloqueado");
        const botsOn = ZPRO_AI_FLAGS.filter((f) => payload?.ticket?.[f] === true);
        if (botsOn.length && m.ticketId) {
            const { data: tok } = await db.from("vivaconnect_channels").select("api_id, api_token").eq("id", ch.id).single();
            const r = await zpro(settings.base_url, tok, "/updateticketinfo",
                { ticketId: Number(m.ticketId), ...Object.fromEntries(botsOn.map((f) => [f, false])) });
            if (!r.ok) console.error(`vivaconnect-webhook: desligar ${botsOn.join(",")} no ticket ${m.ticketId}:`, zproErr(r.status, r.data));
        }

        // modo do número no Z-PRO (waba/baileys + Híbrido) — base da trava de custo Meta no envio.
        // 28/09: payload de ticket WABA nunca manda `hybridMode` (só canal Baileys manda) — "campo
        // ausente" NÃO é "híbrido desligado". Sem essa distinção, toda mensagem recebida reescrevia
        // zpro_hybrid_mode pra null e apagava até a confirmação MANUAL feita em Gestão > VivaConnect
        // (confirmado ao vivo: usuário confirmava, próxima msg zerava de novo, resposta falhava).
        const zw = payload?.ticket?.whatsapp;
        if (zw && (zw.type != null || "hybridMode" in zw)) {
            const zType = zw.type != null ? String(zw.type) : null;
            const patch: Record<string, unknown> = {};
            if (zType !== (ch as any).zpro_type) patch.zpro_type = zType;
            if ("hybridMode" in zw) {
                const zHyb = zw.hybridMode != null ? String(zw.hybridMode) : null;
                if (zHyb !== (ch as any).zpro_hybrid_mode) patch.zpro_hybrid_mode = zHyb;
            }
            if (Object.keys(patch).length) {
                await db.from("vivaconnect_channels").update({ ...patch, zpro_mode_seen_at: new Date().toISOString() }).eq("id", ch.id);
            }
        }

        if (m.whatsappId && !ch.zpro_whatsapp_id) {
            await db.from("vivaconnect_channels").update({ zpro_whatsapp_id: m.whatsappId }).eq("id", ch.id);
        }

        if (m.messageId) {
            const { data: dup } = await db.from("widechat_messages").select("id")
                .eq("provider", "vivaconnect").eq("message_id", m.messageId).limit(1).maybeSingle();
            if (dup) return await done("ignored:duplicada");
        }

        // eco de envio da nossa fila (1ª mensagem / portal / IA / CRM): o worker já
        // gravou em widechat_messages na hora do envio — não duplica.
        if (m.fromMe) {
            const since = new Date(Date.now() - 10 * 60_000).toISOString();
            const { data: ours } = await db.from("vivaconnect_outbox").select("id")
                .eq("number", toZproNumber(m.number) ?? m.number).in("status", ["sending", "sent"]).gte("created_at", since)
                .eq("body", m.body).limit(1).maybeSingle();
            if (ours) return await done(`ignored:eco do envio #${ours.id}`);
        }
        // fromMe fora da fila = agente digitou direto no painel do Z-PRO
        const origin: "channel" | "agent" = m.fromMe ? "agent" : "channel";

        const aluno = !m.fromMe
            ? (await db.rpc("match_aluno_by_phone", { p_phone: m.number }).maybeSingle()).data
            : null;

        let lead = await findLeadByPhone(db, m.number);
        const leadExisted = !!lead;

        // ── Hub do Grupo: contato novo no número antigo do grupo → triagem ──────
        let hubBacklog: HubMsg[] = [];
        let hubRoutingId: number | null = null;
        // agentUserId NÃO bloqueia a triagem: no número oficial do Grupo o Z-PRO já vem com o
        // ticket atribuído a um atendente da Igreja (ticket.user), e o bloqueio antigo fazia o
        // contato pular a triagem e cair no comercial (achado 22/10: Dorivan, Emmanuel, Pr João Batista).
        // telefone que casa com aluno/ex-aluno do Sponte também passa pela triagem quando a mensagem é de Igreja
        // (2026-11-29: "Vim através do culto online" recebeu o aviso do Portal e foi para a Faculdade)
        // Palavra de Igreja (culto, membro...) encaminha SEMPRE, seja o telefone de aluno ou não, exista lead ou não;
        // só não atravessa lead que um humano já está atendendo (dono definido ou Em Contato).
        const falaDeIgreja = ASSUNTO_IGREJA.test(String(m.body ?? ""));
        const humanoAtendendo = !!lead && (!!lead.assigned_to_id || lead.stage_id === 2);
        if (ch.hub_enabled && !m.fromMe && ((!aluno && !lead) || (falaDeIgreja && !humanoAtendendo))) {
            const r = await hubRouteLocked(db, settings, ch, m, log?.id ?? 0);
            if (r.handled) return await done(r.outcome);
            hubBacklog = r.backlog;
            hubRoutingId = r.routingId;
        }
        if (!lead && !m.fromMe && !(aluno && ch.purpose === "official")) {
            const { data: src } = await db.from("lead_sources").select("id").eq("name", VIVACONNECT_SOURCE).maybeSingle();
            const now = new Date().toISOString();
            const name = String(m.contactName ?? "").trim() || `Lead WhatsApp - ${m.number}`;
            const { data: created, error } = await db.from("leads").insert({
                nome_completo: name, telefone: m.number, stage_id: 1, source_id: src?.id ?? null,
                fonte_lead: `VivaConnect — ${ch.name}`, temperatura: "frio", contact_count: 1,
                data_entrada: now, stage_entry_date: now, valor_oportunidade: 0,
                vivaconnect_channel_id: ch.id, vivaconnect_ticket_id: m.ticketId, vivaconnect_contact_id: m.contactId,
                preferred_contact: "whatsapp",
            }).select("id, nome_completo, perfil, assigned_to_id, vivaconnect_channel_id, curso_interesse, stage_id").single();
            if (error) throw new Error(`criar lead: ${error.message}`);
            lead = created;
            // Duas mensagens quase juntas do mesmo número criavam dois leads (ids consecutivos).
            // O de menor id fica; o outro se desfaz antes de receber qualquer coisa.
            const older = await findLeadByPhone(db, m.number, { beforeId: created.id });
            if (older) {
                await db.from("leads").delete().eq("id", created.id);
                lead = older;
            }
        }

        // precisa estar FORA do if(lead) — usada lá embaixo, já fora do escopo do bloco, na
        // chamada de aiReply() (bug real 02/10: `reopenNote` não existia ali, a function
        // quebrava com "ReferenceError: reopenNote is not defined" e ficava muda, sem
        // responder NADA — nem a mensagem antiga nem a nova lógica de reabertura chegavam a
        // rodar; só apareceu no vivaconnect_webhook_logs.outcome, não em lugar nenhum visível
        // no chat)
        let leadReopened = false;
        if (lead) {
            const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
            // Segue o canal de CADA mensagem, igual ticket_id/contact_id logo abaixo — não fica
            // "preso" pro sempre no primeiro canal que falou com esse telefone. Achado ao vivo
            // (29/09): lead antigo tinha vivaconnect_channel_id=2 (Secretaria, teste de 26/09) e
            // continuou "dono" da Secretaria mesmo depois de dias de conversa real acontecendo no
            // canal 5 (FICV 2) — ticket_id/contact_id atualizavam certinho a cada mensagem, só o
            // canal ficava congelado, quebrando o acesso por canal (Gestão > VivaConnect > "Quem
            // atende cada canal") e o indicador de canal no card. Comentário antigo ("FIXO no
            // número que mandou a 1ª mensagem") era sobre a fila de 1ª mensagem automática
            // (vivaconnect-api, lead ainda sem conversa) — não sobre webhook de mensagem recebida.
            if (ch.id !== lead.vivaconnect_channel_id) patch.vivaconnect_channel_id = ch.id;
            if (m.ticketId) patch.vivaconnect_ticket_id = m.ticketId;
            if (m.contactId) patch.vivaconnect_contact_id = m.contactId;

            // ── reabertura: mesma regra do widechat-webhook (decisão do usuário 17/09), agora
            // cobrindo Perdido também (28/09, pedido do usuário) ── cliente escreveu num lead
            // Finalizado/Perdido → sempre volta pra IA Atendendo (ou Entrada, sem IA), nunca
            // direto pra Em Contato com o agente antigo. Motivo (09/10, pedido do usuário):
            // reabrir pode ser sobre um assunto TOTALMENTE diferente do anterior — presumir
            // continuação e devolver pro mesmo agente sem perguntar nada é que tava errado.
            //
            // Isso reverte uma trava de 07/10 (achado ao vivo: despedida da Thayanne à Gabriela
            // + "Muito obrigada" dela reabria a IA com uma pergunta de continuação desnecessária
            // pra um simples agradecimento) — mas o motivo daquele bug não era "reabrir pra IA
            // está errado", era "a IA não sabia reconhecer agradecimento sem conteúdo novo". A
            // instrução `reopened` do ai-agent (abaixo) ganhou essa distinção: só pergunta "é
            // sobre o mesmo assunto ou outro?" quando a fala tiver conteúdo de verdade pra
            // tratar; se for só cortesia (obrigada/valeu/😊), responde curto e devolve sozinha
            // pro Finalizado (json.encerrar_cortesia, tratado dentro de aiReply() abaixo) — sem
            // reviver a trava "quem fechou" que só cobria um caso e quebrava o outro (ver nota
            // de 07/10 no histórico do commit, mantida aqui só como contexto).
            let reopenNote: string | null = null;
            if (leadExisted && !m.fromMe && lead.stage_id) {
                const { data: st } = await db.from("stages").select("name").eq("id", lead.stage_id).maybeSingle();
                const eraPerdido = st?.name ? /perdid/i.test(st.name) : false;
                if (st?.name && /finaliz|encerr|conclu/i.test(st.name) || eraPerdido) {
                    const now = new Date().toISOString();
                    patch.stage_entry_date = now;
                    if (eraPerdido) patch.motivo_perda_id = null; // não é mais um lead perdido
                    patch.assigned_to_id = null;
                    // ninguém ficou dono desse atendimento → libera a IA de novo (sem isso, o
                    // handed_off de uma resposta humana antiga travava a IA pra sempre, mesmo
                    // depois do atendimento finalizado/perdido e reaberto do zero; 28/09)
                    await db.from("ai_lead_sessions").delete().eq("lead_id", lead.id);
                    // sem agente e o canal tem "IA responde" ligado → já cai direto em "IA
                    // Atendendo" (mesma condição de baixo que decide se a IA vai responder
                    // de verdade); nunca mais passa visualmente por Entrada nesse caso —
                    // pedido do usuário 29/09: "já pode cair diretamente na coluna IA, primeiro".
                    const willAi = ch.ai_enabled && !((!!aluno || lead.perfil === "aluno") && ch.purpose === "official") && !m.agentUserId;
                    if (willAi) {
                        const { data: ia } = await db.from("stages").select("id").ilike("name", "%ia atend%").maybeSingle();
                        patch.stage_id = ia?.id ?? 1;
                        reopenNote = `🔁 Reaberto — a IA volta a atender (${eraPerdido ? "estava marcado como perdido" : "estava finalizado"}).`;
                    } else {
                        patch.stage_id = 1;
                        reopenNote = `🔁 Reaberto para Entrada (sem agente atribuído) — cliente voltou a escrever pelo VivaConnect após o atendimento ter sido ${eraPerdido ? "marcado como perdido" : "finalizado"}.`;
                    }
                }
            }
            await db.from("leads").update(patch).eq("id", lead.id);
            leadReopened = !!reopenNote;
            if (reopenNote) {
                const now = String(patch.stage_entry_date);
                await db.from("lead_notes").insert({ lead_id: lead.id, note: reopenNote, created_at: now });
            }

            // veio do hub (menu, etc.): leva a conversa da triagem pro chat do lead (contexto da IA/agente)
            if (hubBacklog.length) {
                await db.from("widechat_messages").insert(hubBacklog.map((h) => ({
                    lead_id: lead!.id, provider: "vivaconnect", channel_id: ch.id, session_id: m.ticketId,
                    type: "text", message: h.texto, origin: h.de === "contato" ? "channel" : "auto",
                    sender_name: h.de === "contato" ? m.contactName : null, raw_data: { hub: true }, created_at: h.em,
                })));
            }
            if (hubRoutingId) await db.from("vivaconnect_hub_routings").update({ lead_id: lead.id }).eq("id", hubRoutingId);

            const { error: msgInsertErr } = await db.from("widechat_messages").insert({
                lead_id: lead.id, provider: "vivaconnect", channel_id: ch.id,
                session_id: m.ticketId, message_id: m.messageId,
                type: m.mediaType && m.mediaType !== "chat" && m.mediaType !== "conversation" ? m.mediaType : "text",
                message: m.body, media_url: m.mediaUrl, origin,
                sender_name: m.fromMe ? null : m.contactName, raw_data: payload, created_at: m.sentAt,
            });
            // 29/09, achado ao vivo: resposta de handoff saiu DUPLICADA pro cliente. A checagem
            // de duplicado lá em cima ("olha antes, grava depois") tem uma janela de corrida —
            // Z-PRO reentrega o webhook se a resposta demorar (e demora: só respondemos depois
            // da IA terminar), e a 2ª entrega passava pela checagem ANTES da 1ª acabar de gravar
            // (lead lookup + reabertura no meio do caminho), chamando a IA e mandando a mesma
            // resposta 2x. `widechat_messages_provider_message_id_key` (unique) pega isso de
            // verdade: 23505 aqui = a OUTRA entrega já processou esta mensagem — para tudo, sem
            // tocar em handoff/IA de novo.
            if (msgInsertErr) {
                if (msgInsertErr.code === "23505") return await done("ignored:duplicada (concorrência)", lead.id);
                throw new Error(`gravar mensagem: ${msgInsertErr.message}`);
            }

            // agente respondeu de verdade → IA sai de vez + sobe pra "Em Contato" (só aqui existe
            // conversa humana em andamento). Só ASSUMIU o ticket sem falar nada ainda → IA sai
            // igual, mas o lead volta pra Entrada (fila, botão Atender), não "Em Contato".
            if (m.fromMe) {
                await markHumanReplied(db, lead.id, "Agente respondeu pelo VivaConnect");
            } else if (m.agentUserId) {
                await markAiHandedOff(db, lead.id, "Agente assumiu o ticket no VivaConnect");
            }
        }

        if (m.fromMe) return await done(`stored:${origin}`, lead?.id ?? null);

        // aluno = matrícula ativa no Sponte OU o NOSSO lead já diz que é aluno (perfil/etapa
        // Matriculado). Só o Sponte não basta: o telefone de lá costuma ser outro (caso real
        // 25/09: aluna em Matriculado escreveu no número da secretaria e o Sponte não casou).
        let isStudent = !!aluno || lead?.perfil === "aluno";
        if (!isStudent && lead?.stage_id) {
            const { data: st } = await db.from("stages").select("name").eq("id", lead.stage_id).maybeSingle();
            isStudent = /matricul/i.test(st?.name ?? "");
        }

        // ── aluno de verdade (QUALQUER canal, não só o oficial) → link do portal, nunca
        // entra no funil comercial ── pedido do usuário 09/10: "quem já é aluno tem que ser
        // direcionado ao portal", pra "Matriculado" passar a significar só quem era lead e
        // virou matrícula de verdade (medir conversão de venda com fidelidade). Antes isso só
        // rodava no canal oficial — no canal comercial (pool), um aluno que escrevesse caía
        // na IA de vendas normalmente. Move pra etapa "Aluno" (nunca mexe se já estiver em
        // Matriculado — conversão de venda real de antes — ou já em Aluno).
        // Aluno que escreve por assunto COMERCIAL (outro curso, promoção, indicação) ou que responde ao aviso do Portal
        // sem falar de suporte vai para a IA de vendas, não para o link do Portal de novo (2026-12-09).
        let alunoComercial = false;
        if (isStudent && lead && !lead.assigned_to_id && m.body && ch.ai_enabled && !m.agentUserId) {
            const { data: stAl } = lead.stage_id ? await db.from("stages").select("name").eq("id", lead.stage_id).maybeSingle() : { data: null };
            if (!/em contato|matricul/i.test(stAl?.name ?? "") && !ALUNO_PELAS_PALAVRAS.test(m.body)) {
                const numeroZ = toZproNumber(m.number);
                const { data: avisado } = numeroZ
                    ? await db.from("vivaconnect_outbox").select("id").eq("kind", "student_reply").eq("number", numeroZ)
                        .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).limit(1).maybeSingle()
                    : { data: null };
                alunoComercial = COMERCIAL_DO_ALUNO.test(m.body) || (!!avisado && !soCortesia(m.body));
                if (alunoComercial && /^aluno/i.test(stAl?.name ?? "")) {
                    const agora = new Date().toISOString();
                    await db.from("leads").update({ stage_id: 1, stage_entry_date: agora, updated_at: agora }).eq("id", lead.id);
                    await db.from("lead_history").insert({ lead_id: lead.id, from_stage_id: lead.stage_id, to_stage_id: 1, changed_at: agora });
                }
            }
        }

        if (isStudent && !alunoComercial) {
            if (lead && lead.stage_id) {
                const { data: st } = await db.from("stages").select("name").eq("id", lead.stage_id).maybeSingle();
                // Em Contato = agente humano assumiu (inclusive puxando de Aluno na mão): não volta
                // pra Aluno nem manda o link do Portal por cima da conversa dele.
                if (/em contato/i.test(st?.name ?? "")) return await done("stored:aluno (em atendimento humano)", lead.id);
                // a etapa Aluno é decisão da equipe (2026-11-19): ex-aluno com matrícula cancelada caía lá sozinho.
                // Exceção certa: quem responde à régua de cobrança é aluno com assunto financeiro (2026-11-24, 4 respostas
                // pararam na Entrada do Comercial no 1º dia da régua)
                if (!/matricul|^aluno/i.test(st?.name ?? "") && !lead.assigned_to_id) {
                    const sufixo = String(m.number ?? "").replace(/\D/g, "").slice(-8);
                    const desde = new Date(Date.now() - 72 * 3600_000).toISOString();
                    const { data: cob } = sufixo.length === 8
                        ? await db.from("vivaconnect_outbox").select("id").eq("kind", "cobranca").like("number", `%${sufixo}`)
                            .gte("created_at", desde).limit(1).maybeSingle()
                        : { data: null };
                    // aluno com matrícula ativa (Vigente/Pré) que escreve pedindo suporte também sai da Entrada
                    // depois do aviso do Portal (2026-11-25); ex-aluno cancelado segue como estava
                    const { data: ativo } = cob ? { data: true } : await db.rpc("match_aluno_ativo_by_phone", { p_phone: m.number });
                    if (cob || ativo === true) {
                        const { data: stAluno } = await db.from("stages").select("id").ilike("name", "aluno%").limit(1).maybeSingle();
                        if (stAluno?.id) {
                            await db.from("leads").update({ stage_id: stAluno.id, stage_entry_date: new Date().toISOString(), perfil: "aluno", updated_at: new Date().toISOString() }).eq("id", lead.id);
                            await db.from("lead_history").insert({ lead_id: lead.id, from_stage_id: lead.stage_id, to_stage_id: stAluno.id, changed_at: new Date().toISOString() });
                            await db.from("ai_lead_sessions").delete().eq("lead_id", lead.id);
                        }
                    }
                }
            }
            // quem recebe o aviso do Portal não fica preso em "IA Atendendo" sem resposta de ninguém (caso Bruna, 2026-12-09)
            if (lead?.stage_id === 9) await markAiHandedOff(db, lead.id, "Aluno: aviso do Portal enviado, sem IA");
            if (!settings.student_reply_enabled) return await done("stored:aluno (resposta do portal desligada)", lead?.id ?? null);
            // aluno com matrícula ativa pedindo financeiro/secretaria/suporte: o atendimento é aberto sozinho no Portal
            // e o protocolo vai pelo WhatsApp (2026-12-28, pedido do usuário)
            if (m.body && !lead?.assigned_to_id && ALUNO_PELAS_PALAVRAS.test(m.body)) {
                try {
                    const numAt = toZproNumber(m.number)!;
                    const r = await abrirAtendimentoDoAluno(db, { telefone: m.number, texto: m.body, leadId: lead?.id ?? null });
                    if (r.ok) {
                        const { data: jaAvisado } = await db.from("vivaconnect_outbox").select("id").eq("kind", "student_reply").eq("number", numAt).like("body", `%Protocolo: *${r.protocolo}*%`)
                            .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).limit(1).maybeSingle();
                        if (jaAvisado) return await done(`stored:aluno (atendimento ${r.protocolo} já informado)`, lead?.id ?? null);
                        await db.from("vivaconnect_outbox").insert({
                            lead_id: lead?.id ?? null, channel_id: ch.id, kind: "student_reply", number: numAt,
                            body: `Oi, ${firstName(r.nome) || "tudo bem"}! 😊 Aqui é o atendimento *comercial*, e não resolvemos assuntos de quem já é aluno.\n\n` +
                                `Por isso já abri o seu atendimento no *Portal do Aluno*:\n📋 Protocolo: *${r.protocolo}*\n\n` +
                                `👉 *Entre no Portal para acompanhar e responder:* ${r.link}\n🔑 Login: seu CPF. Primeira senha: também o CPF (só números).\n\n` +
                                `⚠️ A Secretaria e o Financeiro só atendem por lá: se você não entrar no Portal, não vai ver as respostas.`,
                        });
                        if (lead?.id) await db.from("lead_notes").insert({ lead_id: lead.id, note: `📋 Atendimento ${r.protocolo} ${r.novo ? "aberto" : "já existia"} no Portal automaticamente (assunto de aluno).` });
                        return await done(`stored:aluno → atendimento ${r.protocolo} ${r.novo ? "aberto" : "reaproveitado"}`, lead?.id ?? null);
                    }
                    console.log("atendimento-auto não aberto:", r.motivo);
                } catch (e) {
                    console.error("atendimento-auto:", e);
                }
            }
            const since = new Date(Date.now() - 24 * 3600_000).toISOString();
            const number = toZproNumber(m.number)!;
            const { data: recent } = await db.from("vivaconnect_outbox").select("id")
                .eq("kind", "student_reply").eq("number", number).gte("created_at", since).limit(1).maybeSingle();
            if (recent) {
                // reaberto pela mensagem do cliente e sem ninguém para responder: sai de IA Atendendo (caso Lorena, 2026-12-28)
                if (lead?.id) {
                    const { data: fresh } = await db.from("leads").select("stage_id").eq("id", lead.id).maybeSingle();
                    if (fresh?.stage_id === 9) { await markAiHandedOff(db, lead.id, "Aluno: aviso do Portal já enviado, sem IA"); await moveToEntradaFromAiAttending(db, lead.id); }
                    // já tem atendimento aberto no Portal: lembra o protocolo em vez de ficar mudo
                    const { data: tk } = await db.from("tickets").select("protocolo").eq("lead_id", lead.id)
                        .not("status", "in", "(resolvido,fechado)").order("created_at", { ascending: false }).limit(1).maybeSingle();
                    if (tk?.protocolo && m.body) {
                        const { data: lembrado } = await db.from("vivaconnect_outbox").select("id").eq("kind", "student_reply").eq("number", number)
                            .like("body", `%Protocolo: *${tk.protocolo}*%lembrete%`).gte("created_at", since).limit(1).maybeSingle();
                        if (!lembrado) {
                            await db.from("vivaconnect_outbox").insert({
                                lead_id: lead.id, channel_id: ch.id, kind: "student_reply", number,
                                body: `Oi! 😊 Este é o atendimento comercial. O seu assunto já está com a Secretaria, no atendimento 📋 Protocolo: *${tk.protocolo}* (lembrete).\n\n` +
                                    `👉 Acompanhe e responda pelo Portal do Aluno: ${await portalUrl()}\n🔑 Login: seu CPF.`,
                            });
                            return await done(`stored:aluno (lembrete do atendimento ${tk.protocolo})`, lead.id);
                        }
                    }
                }
                return await done("stored:aluno (portal já enviado nas últimas 24h)", lead?.id ?? null);
            }
            await db.from("vivaconnect_outbox").insert({
                lead_id: lead?.id ?? null, channel_id: ch.id, kind: "student_reply", number,
                body: fillTemplate(settings.student_reply_template, { primeiro_nome: firstName(m.contactName ?? (aluno as any)?.aluno) || "tudo bem" }),
            });
            return await done("stored:aluno → link do portal enfileirado", lead?.id ?? null);
        }

        // ── canal com "IA responde" marcado: IA de vendas ────────────────────
        // isStudent (qualquer canal) já saiu mais acima com o link do portal — chegar aqui
        // já garante que não é aluno. 29/09, achado ao vivo: dois leads de teste batiam em
        // match_aluno_by_phone por telefone de teste reaproveitado — fixado depois trocando
        // o match pra DDD + 8 dígitos (phone_ddd8), não só os últimos 8 soltos.
        if (ch.ai_enabled && lead && !m.agentUserId) {
            const outcome = await aiReply(db, settings, lead.id, ch.id, m.number, leadReopened);
            return await done(`stored:${outcome}`, lead.id);
        }

        return await done("stored", lead?.id ?? null);
    } catch (e) {
        console.error("vivaconnect-webhook:", e);
        return await done(`error:${(e as Error).message}`.slice(0, 500));
    }
});

// Palavras que só fazem sentido para a Igreja (sem 'rematrícula', 'escola' etc., que alunos usam no suporte).
// Assunto comercial de quem já é aluno: outro curso, promoção, indicação (sem 'valor'/'desconto' soltos, que aluno usa no financeiro).
const COMERCIAL_DO_ALUNO = /\b(outro|novo|nova|segundo|segunda|mais um)\s+(curso|cursos|gradua[çc][ãa]o|p[óo]s|turma)\b|\bp[óo]s[- ]?gradua[çc][ãa]o\b|\bpromo[çc][ãa]o|\bpromo[çc][õo]es\b|black november|\binscri[çc][ãa]o\b|\binscrever\b|\bindica[çc][ãa]o\b|\bindicar\b|\bquero (fazer|cursar|conhecer|saber (mais )?(sobre|dos?|das?) (cursos?|p[óo]s|gradua))|\bconhecer (os |o )?cursos?\b|\bvestibular\b/i;
const ASSUNTO_IGREJA = /\bcultos?\b|\bmembros?\b|\bmembresias?\b|\bbatismos?\b|\bc[eé]lulas?\b|\bpastor|\bigrejas?\b|\bdiz[íi]mo|minist[eé]rio|\bretiros?\b|\bora[çc][ãa]o\b/i;

// Aluno reconhecido pelo conteúdo da conversa: etapa "Aluno" + link do Portal, e a IA para.
async function tratarAlunoAtual(db: any, settings: any, leadId: number, channelId: number, num: string): Promise<string> {
    const { data: leadRow } = await db.from("leads").select("nome_completo, stage_id, assigned_to_id").eq("id", leadId).maybeSingle();
    let moverParaAluno = false;
    if (leadRow?.stage_id) {
        const { data: st } = await db.from("stages").select("name").eq("id", leadRow.stage_id).maybeSingle();
        if (/em contato/i.test(st?.name ?? "")) return `ia:aluno_atual ignorado (lead em atendimento humano)`;
        // quem se declara aluno na conversa (sem dono, fora de Matriculado/Aluno) sai da Entrada (2026-11-25, caso Romildo)
        moverParaAluno = !leadRow.assigned_to_id && !/matricul|^aluno/i.test(st?.name ?? "");
    }
    if (moverParaAluno) {
        const { data: stAluno } = await db.from("stages").select("id").ilike("name", "aluno%").limit(1).maybeSingle();
        if (stAluno?.id) {
            const agora = new Date().toISOString();
            await db.from("leads").update({ stage_id: stAluno.id, stage_entry_date: agora, perfil: "aluno", updated_at: agora }).eq("id", leadId);
            await db.from("lead_history").insert({ lead_id: leadId, from_stage_id: leadRow.stage_id, to_stage_id: stAluno.id, changed_at: agora });
        }
    }
    const jaAvisado = (await db.from("vivaconnect_outbox").select("id").eq("kind", "student_reply").eq("number", toZproNumber(num) ?? num)
        .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).limit(1).maybeSingle()).data;
    if (!jaAvisado && settings.student_reply_enabled && String(settings.student_reply_template ?? "").trim()) {
        await db.from("vivaconnect_outbox").insert({
            lead_id: leadId, channel_id: channelId, kind: "student_reply", number: num,
            body: fillTemplate(settings.student_reply_template, { primeiro_nome: firstName(leadRow?.nome_completo ?? "") || "tudo bem" }),
        });
        await kickOutbox();
    }
    await db.from("ai_lead_sessions").delete().eq("lead_id", leadId);
    return moverParaAluno ? "ia:aluno (pelo conteúdo) → Aluno, link do portal, IA parou" : "ia:aluno (pelo conteúdo) → link do portal, IA parou";
}

// Reserva quando a OpenAI falha: sem ela ninguém reconhece aluno pelo conteúdo (Nubia, 04/11).
// Frases deliberadamente específicas, para não pegar quem só pergunta do curso antes de se matricular.
const ALUNO_PELAS_PALAVRAS = /\b(j[áa]\s+)?sou\s+(ex[- ]?)?(aluno|aluna)\b|portal do aluno|\b(meu|minha|meus|minhas)\s+(curso|disciplinas?|notas?|boletos?|mensalidades?|matr[íi]cula|tutor|tutora|professor|professora)\b|n[ãa]o\s+(tem|aparece|consigo)\s+(a\s+)?disciplinas?|disciplinas?\s+(para|pra)\s+estudar|trancamento|rematr[íi]cula|segunda chamada|hist[óo]rico escolar|acesso ao (portal|ava|moodle)|\b(moodle|ava)\b|\bfinanceiro\b|\bsecretaria\b|\bboletos?\b|\bparcelas?\b|\bmensalidades?\b|\bsegunda via\b|\bdeclara[çc][ãa]o\b|\bsuporte\b|\bcoordena[çc][ãa]o\b|\bpagamento (da|de|do) (mensalidade|parcela|boleto)/i;


// Despedida pura (obrigada, valeu, tchau, Deus abençoe...): quem só agradece não deve nada a ninguém, o atendimento
// termina em Finalizado em vez de ficar em "IA Atendendo" (caso Viviane, 2026-11-18). Conservador: todas as palavras
// precisam ser de cortesia, ter ao menos um agradecimento/despedida de verdade e não haver pergunta. "sim, obrigada"
// ou "ok, e o valor?" seguem para a IA, porque podem ser resposta ao que perguntamos.
const CORTESIA_FORTE = new Set(["obrigado", "obrigada", "obrigadao", "obg", "valeu", "vlw", "agradeco", "gratidao", "grato", "grata", "tchau", "abraco", "abracos", "abencoe", "abencoar", "disponha", "amem", "paz"]);
const CORTESIA_FRACA = new Set(["certo", "ok", "okay", "blz", "beleza", "combinado", "perfeito", "show", "otimo", "otima", "legal", "tudo", "bem", "muito", "muita", "demais", "ate", "logo", "mais", "breve", "deus", "te", "voce", "voces", "vc", "tenha", "uma", "boa", "bom", "dia", "noite", "tarde", "semana", "de", "nada", "pela", "por", "atencao", "ajuda", "tambem", "tbm", "igualmente", "entendi", "entendido", "tranquilo", "qualquer", "coisa", "eu", "aviso", "chamo", "fique", "com", "e", "a", "o", "ao", "para", "pra", "voces", "gente", "pessoal", "viu", "ta", "tá", "ne"]);
function soCortesia(texto: string): boolean {
    const t = String(texto ?? "");
    if (!t.trim() || t.includes("?")) return false;
    const palavras = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
    if (!palavras.length || palavras.length > 12) return false;
    return palavras.some((w) => CORTESIA_FORTE.has(w)) && palavras.every((w) => CORTESIA_FORTE.has(w) || CORTESIA_FRACA.has(w));
}


// Lead novo que já pergunta algo (valor, grade, bolsa...) não pode receber SÓ o texto fixo de apresentação: a dúvida
// ficava sem resposta (caso Larissa, 2026-12-04: "Qual valor do curso de psicologia?" → só "Aqui é a Vivi").
const PERGUNTA_CONCRETA = /\?|\b(valor(es)?|pre[çc]o|quanto|mensalidade|investimento|grade|disciplinas?|dura[çc][ãa]o|inscri[çc][ãa]o|matr[íi]cula|bolsa|desconto|vestibular|presencial|ead|como funciona|quando (come[çc]a|inicia)|certificado|diploma|carga hor[áa]ria|pravaler|financiamento|informa[çc][õo]es|saber mais|interesse|preench\w+ (meus )?dados|p[áa]gina)\b/i;
function temPerguntaConcreta(hist: any[]): boolean {
    const cauda: string[] = [];
    for (const h of hist) { if (h.origin === "channel") { if (h.message) cauda.push(String(h.message)); } else break; }
    return cauda.some((t) => PERGUNTA_CONCRETA.test(t));
}

async function finalizarPorCortesia(db: any, leadId: number, nota: string, motivo: string) {
    const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();
    const now = new Date().toISOString();
    if (fin) await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", leadId);
    await db.from("lead_notes").insert({ lead_id: leadId, note: nota, created_at: now });
    await db.from("ai_lead_sessions").upsert({ lead_id: leadId, status: "handed_off", handoff_reason: motivo, handed_off_at: now, updated_at: now });
}

// Áudio do cliente vira texto (OpenAI) e é gravado em `message`, para a Vivi responder e a equipe ler (2026-12-09: áudios
// ficavam sem resposta). Só os áudios do cliente ainda sem texto, depois da última fala nossa; falha = segue como antes.
async function transcreverAudios(db: any, leadId: number): Promise<void> {
    try {
        const { data: ult } = await db.from("widechat_messages").select("created_at")
            .eq("lead_id", leadId).eq("provider", "vivaconnect").eq("interno", false).neq("origin", "channel")
            .order("created_at", { ascending: false }).limit(1).maybeSingle();
        let q = db.from("widechat_messages").select("id, media_url, raw_data").eq("lead_id", leadId).eq("provider", "vivaconnect")
            .eq("origin", "channel").eq("interno", false).in("type", ["sounds", "audio", "ptt"])
            .or("message.is.null,message.eq.").order("created_at", { ascending: false }).limit(2);
        if (ult?.created_at) q = q.gt("created_at", ult.created_at);
        const { data: audios } = await q;
        if (!audios?.length) return;
        const key = await getSecret("OPENAI_API_KEY");
        for (const a of audios) {
            // O webhook não traz o arquivo (o link do WhatsApp exige token): o espelho no nosso bucket é feito pela ação `media` do
            // vivaconnect-api (busca no Z-PRO). Antes só rodava quando alguém abria a conversa no CRM, então o áudio chegava sem
            // link na hora da IA e ficava sem resposta (2026-12-14, casos Matheus Fischer e Luis de Melo).
            let url: string | null = a.media_url ?? null;
            for (let i = 0; !url && i < 3; i++) {
                if (i) await new Promise((res) => setTimeout(res, 2500));
                try {
                    const mr = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/vivaconnect-api`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
                        body: JSON.stringify({ action: "media", message_row_id: a.id }),
                        signal: AbortSignal.timeout(20000),
                    });
                    url = (await mr.json().catch(() => ({})))?.url ?? null;
                } catch (e) { console.error("espelho do áudio:", e); }
            }
            if (!url) continue;
            const r = await fetch(url);
            if (!r.ok) continue;
            const blob = await r.blob();
            if (blob.size > 24 * 1024 * 1024) continue;
            let texto = "";
            for (const modelo of ["gpt-4o-mini-transcribe", "whisper-1"]) {
                const fd = new FormData();
                const tipo = (r.headers.get("content-type") ?? blob.type ?? "").toLowerCase();
                const ext = /mpeg|mp3/.test(tipo) ? "mp3" : /ogg|opus/.test(tipo) ? "ogg" : /mp4|m4a|aac/.test(tipo) ? "m4a" : /wav/.test(tipo) ? "wav" : /webm/.test(tipo) ? "webm" : /\.(\w{3,4})(\?|$)/.exec(url)?.[1] ?? "mp3";
                fd.append("file", new File([blob], `audio.${ext}`, { type: tipo || "audio/mpeg" }));
                fd.append("model", modelo);
                fd.append("language", "pt");
                const t = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
                if (t.ok) { texto = String((await t.json())?.text ?? "").trim(); break; }
                console.error("transcrição", modelo, t.status, (await t.text()).slice(0, 200));
            }
            if (texto) await db.from("widechat_messages").update({ message: texto, raw_data: { ...(a.raw_data ?? {}), transcricao: true } }).eq("id", a.id);
        }
    } catch (e) { console.error("transcreverAudios:", e); }
}

async function aiReply(db: any, settings: any, leadId: number, channelId: number, number: string, isReopen: boolean): Promise<string> {
    await transcreverAudios(db, leadId);
    const { data: hist } = await db.from("widechat_messages").select("origin, message, created_at")
        .eq("lead_id", leadId).eq("provider", "vivaconnect").eq("interno", false).order("created_at", { ascending: false }).limit(20);
    const messages = (hist ?? []).reverse()
        .filter((h: any) => h.message)
        .map((h: any) => ({ role: h.origin === "channel" ? "user" : "assistant", content: h.message }));
    // Corrida (caso lucianomarcal37, 2026-12-09): a saudação fixa já saiu e foi gravada ANTES desta checagem, então a última
    // fala parecia nossa e a pergunta do cliente ficava sem resposta. Saudação automática nos últimos 2 min depois de
    // fala do cliente não conta como resposta: sai da lista e segue como "já saudou".
    let saudouAgora = false;
    const ultAuto = (hist ?? []).filter((h: any) => h.message)[(hist ?? []).filter((h: any) => h.message).length - 1];
    if (ultAuto && ultAuto.origin === "auto" && Date.now() - new Date(ultAuto.created_at).getTime() < 120_000
        && messages.length >= 2 && messages[messages.length - 1].role === "assistant" && messages[messages.length - 2].role === "user") {
        messages.pop();
        saudouAgora = true;
    }
    if (!messages.length || messages[messages.length - 1].role !== "user") {
        // Última fala do cliente é só mídia (áudio, imagem, arquivo, contato): a IA não tem texto
        // para responder e o lead ficava parado em "IA Atendendo" para sempre (2026-11-17).
        const ultima = (hist ?? [])[0];
        if (ultima && ultima.origin === "channel" && !ultima.message) {
            await markAiHandedOff(db, leadId, "Cliente enviou áudio/imagem/arquivo, que a IA não lê");
            await db.from("lead_notes").insert({
                lead_id: leadId, created_at: new Date().toISOString(),
                note: "🎧 Cliente enviou áudio/imagem/arquivo e a IA não consegue ler: lead passado para a Entrada para as agentes atenderem.",
            });
            return "ia:mídia sem texto → Entrada";
        }
        return "ia:sem fala do lead";
    }

    const ultimaFala = String(messages[messages.length - 1].content ?? "");
    // Atendente humana falou nas últimas 24 h: a despedida do cliente é resposta a ela, não à IA (caso Pedro Francisco, 2026-12-18:
    // "obrigado" no meio da matrícula finalizou o lead). Só desliga ESTE atalho; o resto segue para o ai-agent, que já respeita
    // a sessão "handed_off" (a 1ª versão pulava a IA inteira e deixou lead reaberto sem resposta, 18–21/12).
    const agenteRecente = (hist ?? []).some((h: any) => h.origin === "agent" && Date.now() - new Date(h.created_at).getTime() < 24 * 3600_000);
    if (!agenteRecente && messages.some((m: any) => m.role === "assistant") && soCortesia(ultimaFala)) {
        await finalizarPorCortesia(db, leadId, "✅ Cliente só agradeceu/se despediu, sem nada pendente: atendimento finalizado sozinho (sem resposta).", "Despedida/agradecimento do cliente");
        return "ia:cortesia (despedida) → Finalizado";
    }

    const botPeer = detectAutomatedPeer(hist ?? []);
    if (botPeer) {
        await markAiHandedOff(db, leadId, `Possível robô do outro lado — ${botPeer}`);
        await db.from("lead_notes").insert({
            lead_id: leadId, created_at: new Date().toISOString(),
            note: `🤖⚠️ IA parou de responder — ${botPeer}. Revise manualmente antes de continuar.`,
        });
        return `ia:pulou (${botPeer})`;
    }

    // 1º turno da IA com esse lead (nunca teve ai_lead_sessions: é lead novo, ou reabriu
    // depois de Finalizado/Perdido — o reopen já apaga a sessão antiga): manda o texto FIXO
    // de "1ª mensagem" (Gestão > VivaConnect), não uma saudação inventada pela OpenAI —
    // pedido do usuário 29/09: "você não está respeitando o texto cadastrado". Da 2ª
    // mensagem em diante a conversa segue livre, pela IA de verdade.
    //
    // EXCETO se o contato já falou com a gente há pouco (first_message_skip_hours, padrão
    // 48h) — achado ao vivo: lead pediu contato da Igreja (encerra o atendimento da
    // Faculdade), 12 min depois voltou perguntando de Direito, e levou a saudação inteira
    // de novo porque a sessão tinha sido apagada. Contato recente → pula a saudação, a IA já
    // responde direto ao que foi perguntado (o prompt já instrui a nunca se reapresentar).
    //
    // EXCETO TAMBÉM se for uma REABERTURA de verdade (isReopen, vindo do Finalizado/Perdido lá
    // de cima) — achado ao vivo 02/10: o texto fixo usa {curso} = leads.curso_interesse, que
    // nunca é limpo no encerramento; lead que writeu de novo sobre OUTRO assunto (matrícula do
    // fundamental) recebeu "Recebemos seu interesse no curso de História do Cristianismo"
    // (assunto do atendimento ANTERIOR, já finalizado) — presumindo continuação em vez de
    // perguntar. Reabertura cai direto na IA de verdade, com instrução própria pra perguntar
    // se é o mesmo assunto de antes ou algo novo (`reopened: true` no corpo abaixo) — nunca o
    // texto fixo de 1ª mensagem, que é pra lead literalmente novo vindo de anúncio.
    const { data: sess } = await db.from("ai_lead_sessions").select("lead_id").eq("lead_id", leadId).maybeSingle();

    // Contato ATIVO nosso (a 1ª mensagem saiu de nós, kind='first_message' — "pool, contato
    // ativo" em Gestão > VivaConnect): a IA não pode assumir sozinha a 1ª resposta do lead,
    // pedido do usuário 06/10 ("quando for contato ativo nosso, a IA não pode entrar
    // automaticamente"). Fica em handed_off (igual um agente já ter assumido) até um humano
    // decidir — "Devolver para a IA" no painel. Só vale a 1ª vez (!sess); depois que a sessão
    // existe, segue o fluxo normal de handed_off/reactivate que já existe.
    //
    // EXCETO quando não é de fato um disparo frio nosso:
    //  1) lead vindo de Formulário de Marketing (leads.from_marketing_form) — o "contato
    //     ativo" ali é só o sistema respondendo ao interesse que a PESSOA demonstrou
    //     preenchendo o formulário. Achado ao vivo 09/10: três leads do form "Teologia EAD"
    //     (Izabella, Dave, Jucimara) perguntaram algo de verdade e a IA ficou muda esperando
    //     um humano — a regra de 06/10 foi pensada pra campanha de reconexão/disparo frio,
    //     não pra quem pediu contato pela LP.
    //  2) a PESSOA escreveu pra gente primeiro (existe mensagem origin='channel' ANTES do
    //     first_message ter sido enfileirado) — o gatilho vivaconnect_enqueue_first_message
    //     dispara pra QUALQUER lead novo do WhatsApp, inclusive quem já mandou mensagem
    //     inbound de verdade (preferred_contact é setado na criação do lead, não só em
    //     campanha fria). Achado ao vivo 13/10: lead "Lucia Leal" escreveu primeiro pelo Hub
    //     oficial ("já preenchi meus dados... quero mais informações"), recebeu a saudação da
    //     Vivi como resposta, e quando perguntou "Valores do curso" a IA ficou muda do mesmo
    //     jeito — não é "contato ativo nosso" nenhuma das duas vezes, foi ELA que começou.
    if (!sess) {
        const { data: activeContact } = await db.from("vivaconnect_outbox").select("id, created_at")
            .eq("lead_id", leadId).eq("kind", "first_message").limit(1).maybeSingle();
        if (activeContact) {
            const { data: leadRow } = await db.from("leads").select("from_marketing_form").eq("id", leadId).maybeSingle();
            const { data: priorInbound } = await db.from("widechat_messages").select("id")
                .eq("lead_id", leadId).eq("origin", "channel").lt("created_at", activeContact.created_at).limit(1).maybeSingle();
            if (!leadRow?.from_marketing_form && !priorInbound) {
                await markAiHandedOff(db, leadId, "Contato ativo nosso — 1ª resposta do lead aguarda atendimento humano");
                return "ia:pulou (contato ativo, aguardando humano)";
            }
        }
    }

    const lastAuto = (hist ?? []).find((h: any) => h.origin === "auto" && h.message);
    const contatoRecente = !!lastAuto && Date.now() - new Date(lastAuto.created_at).getTime() < Number(settings.first_message_skip_hours ?? 48) * 3600_000;
    let saudacaoJaEnviada = saudouAgora;
    if (!sess && !isReopen && !contatoRecente && settings.first_message_enabled && String(settings.first_message_template ?? "").trim()) {
        // lead literalmente recém-criado nesta mesma request já pode ter o gatilho do banco
        // (vivaconnect_enqueue_first_message) enfileirado o mesmo texto — não manda 2x.
        const { data: already } = await db.from("vivaconnect_outbox").select("id")
            .eq("lead_id", leadId).eq("kind", "first_message")
            .gte("created_at", new Date(Date.now() - 60_000).toISOString()).limit(1).maybeSingle();
        if (!already) {
            const { data: leadRow } = await db.from("leads")
                .select("nome_completo, courses:curso_interesse(name)").eq("id", leadId).maybeSingle();
            const curso = (leadRow as any)?.courses?.name as string | undefined;
            const nome = firstName(leadRow?.nome_completo ?? "");
            const msg = fillTemplate(settings.first_message_template, {
                primeiro_nome: nome || "tudo bem", curso: curso ?? "",
                curso_trecho: curso ? ` no curso de ${curso}` : "",
            });
            // kind 'ai_reply', não 'first_message': isto é RESPOSTA a uma mensagem que o
            // lead acabou de mandar (reabriu a conversa, ou é lead novo sem o gatilho ainda
            // ter enfileirado) — não é disparo proativo/frio. 'first_message' tem janela de
            // horário + intervalo mínimo por número (proteção contra número cair por disparo
            // em masso pra quem nunca falou com a gente); 'ai_reply' sai na hora, sem essa
            // trava — mesmo risco de responder rápido que já existe pra qualquer outra
            // resposta da IA. 29/09, pedido do usuário: 1ª resposta em ~5s.
            await db.from("vivaconnect_outbox").insert({
                lead_id: leadId, channel_id: channelId, kind: "ai_reply",
                number: toZproNumber(number) ?? number, body: msg,
            });
            await kickOutbox();
        }
        await db.from("ai_lead_sessions").upsert({ lead_id: leadId, status: "active", ai_turns: 0, updated_at: new Date().toISOString() });
        await advanceAiStage(db, leadId, false);
        // hist está do mais novo para o mais antigo: se o lead já fez uma pergunta, a IA responde logo em seguida
        if (!temPerguntaConcreta(hist ?? [])) return "ia:1ª mensagem (texto configurado)";
        saudacaoJaEnviada = true;
    }

    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-agent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
        body: JSON.stringify({ action: "reply", lead_id: leadId, messages, ...(!sess && isReopen ? { reopened: true } : {}), ...(saudacaoJaEnviada ? { greeted: true } : {}) }),
        signal: AbortSignal.timeout(90000),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) {
        const falasDoLead = messages.filter((x: any) => x.role === "user").slice(-6).map((x: any) => x.content).join("\n");
        if (ALUNO_PELAS_PALAVRAS.test(falasDoLead)) {
            const num0 = toZproNumber(number) ?? number;
            return `${await tratarAlunoAtual(db, settings, leadId, channelId, num0)} (IA indisponível, pelas palavras)`;
        }
        return `ia:erro ${out?.error ?? r.status}`;
    }
    if (out.skipped) return `ia:pulou (${out.reason})`;
    // `replies` = a resposta quebrada em BLOCOS (ex.: grade numa mensagem, valores em
    // outra — pedido do usuário 29/09) — cada item vira uma linha própria na fila, todas
    // com o mesmo scheduled_at (agora), pra sair juntas no mesmo kickOutbox como mensagens
    // sequenciais de verdade, não só parágrafos emendados numa mensagem só. `reply` (string
    // única) é fallback se a IA ainda devolver o formato antigo.
    const blocks: string[] = (Array.isArray(out.replies) && out.replies.length ? out.replies : (out.reply ? [out.reply] : []))
        .map((b: unknown) => String(b ?? "").trim()).filter(Boolean);
    const num = toZproNumber(number) ?? number;

    // Assunto de OUTRA empresa do grupo (Igreja/Escola/Fundação/etc), mesmo o lead já sendo
    // da Faculdade (29/09, achado ao vivo: "como faço pra ser membro?" — a IA da Faculdade
    // tentava responder sozinha, chutava a empresa errada e ainda fazia handoff pra um
    // consultor da Faculdade sem sentido). ai-agent já reconheceu e devolveu o redirect
    // pronto em `replies` — só falta mandar (kind hub_redirect, mesma regra de custo Meta
    // de um redirect do Hub) e ENCERRAR esse atendimento da Faculdade (não fica pendente
    // esperando um humano da Faculdade agir em algo que não é da Faculdade).
    if (out.otherCompany) {
        for (const body of blocks) await db.from("vivaconnect_outbox").insert({ lead_id: leadId, channel_id: channelId, kind: "hub_redirect", number: num, body });
        await kickOutbox();
        // 09/10, achado ao vivo: lead já na Faculdade que muda de assunto pra Igreja no meio
        // da conversa caía aqui com a MESMA mensagem de número novo do Hub (redirectText) —
        // bug igual ao do hubRoute(), só que nesta outra rota (checkOtherCompany, lead já
        // existente). Destino com fila do Z-PRO: move o ticket de verdade, igual lá.
        if (out.otherCompany.zpro_queue_id) {
            const { data: lead2 } = await db.from("leads").select("vivaconnect_ticket_id").eq("id", leadId).maybeSingle();
            if (lead2?.vivaconnect_ticket_id) {
                const { data: tok } = await db.from("vivaconnect_channels").select("api_id, api_token").eq("id", channelId).single();
                const r = await zpro(settings.base_url, tok, "/updateticketinfo", { ticketId: Number(lead2.vivaconnect_ticket_id), queueId: out.otherCompany.zpro_queue_id });
                if (!r.ok) console.error(`vivaconnect-webhook: mover ticket ${lead2.vivaconnect_ticket_id} pra fila ${out.otherCompany.zpro_queue_id}:`, zproErr(r.status, r.data));
            }
        }
        const { data: fin } = await db.from("stages").select("id").or("name.ilike.%finaliz%,name.ilike.%encerr%").limit(1).maybeSingle();
        const now = new Date().toISOString();
        const note = `🔀 Transferência de setor — assunto de "${out.otherCompany.nome}", não da Faculdade. Encaminhado com o contato deles.`;
        if (fin) await db.from("leads").update({ stage_id: fin.id, stage_entry_date: now, updated_at: now }).eq("id", leadId);
        await db.from("lead_notes").insert({ lead_id: leadId, note, created_at: now });
        await db.from("ai_lead_sessions").delete().eq("lead_id", leadId);
        return `ia:transferência de setor → ${out.otherCompany.nome}`;
    }

    // Aluno de verdade que o Sponte não casou pelo telefone (achado ao vivo 13/10, lead
    // "Annelize Tomé": perguntou sobre mensalidade atrasada, não bateu no match_aluno_by_phone
    // — caiu aqui, no fluxo comercial, em vez do fluxo dedicado de aluno lá em cima (isStudent)
    // — que manda pro Portal e PARA). A IA reconhece pelo CONTEÚDO (ver instrução
    // "aluno_atual" em ai-agent/index.ts) — mesmo tratamento do isStudent: mensagem fixa do
    // Portal (não o texto livre que a IA escreveu), etapa "Aluno", e para — nunca mais uma
    // comercial pra essa pessoa.
    if (out.aluno_atual) return await tratarAlunoAtual(db, settings, leadId, channelId, num);

    // Reabertura que era só cortesia (agradecimento/confirmação, sem assunto novo pra
    // tratar) — pedido do usuário 09/10: a IA responde curto e já devolve pro Finalizado
    // sozinha, em vez de ficar "pendurada" em IA Atendendo esperando uma próxima fala que
    // não vai vir. Só a própria IA decide isso (json.encerrar_cortesia), com o contexto
    // todo da reabertura — ver instrução `reopened` em ai-agent/index.ts.
    if (out.encerrar_cortesia) {
        for (const body of blocks) await db.from("vivaconnect_outbox").insert({ lead_id: leadId, channel_id: channelId, kind: "ai_reply", number: num, body });
        if (blocks.length) await kickOutbox();
        await finalizarPorCortesia(db, leadId,
            isReopen ? "🔁✅ Reaberto só por cortesia (agradecimento) — a IA respondeu e já devolveu pro Finalizado sozinha." : "✅ Cliente só agradeceu/se despediu, sem nada pendente: atendimento finalizado sozinho.",
            isReopen ? "Reabertura só por cortesia — reencerrado automaticamente" : "Despedida/agradecimento do cliente");
        return "ia:cortesia → reencerrado";
    }

    // Resposta vazia sem ser cortesia: antes saía uma mensagem em branco que o Z-PRO recusava (400) e o lead ficava
    // preso em IA Atendendo para sempre. Passa para a Entrada para uma pessoa olhar.
    if (!blocks.length) {
        await markAiHandedOff(db, leadId, "IA não gerou resposta");
        await db.from("lead_notes").insert({ lead_id: leadId, created_at: new Date().toISOString(), note: "🤖 A IA não gerou resposta para a última mensagem: lead passado para a Entrada para as agentes atenderem." });
        return "ia:resposta vazia → Entrada";
    }

    for (const body of blocks) {
        await db.from("vivaconnect_outbox").insert({ lead_id: leadId, channel_id: channelId, kind: "ai_reply", number: num, body });
    }
    await kickOutbox();
    await advanceAiStage(db, leadId, !!out.handoff);
    return out.handoff ? "ia:respondeu + handoff" : "ia:respondeu";
}

/** Dispara o worker da fila agora (senão só sai no próximo ciclo do cron, até 1 min). */
async function kickOutbox() {
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/vivaconnect-api`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
        body: JSON.stringify({ action: "process_outbox" }),
        signal: AbortSignal.timeout(30000),
    }).catch((e) => console.error("vivaconnect-webhook: process_outbox:", e.message));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HUB_DEBOUNCE_MS = 4000;

/**
 * Um contato por vez + espera curta: se chegar outra mensagem do mesmo número enquanto
 * isso ("Oi" … "quero ser membro"), esta só entra no histórico e a MAIS NOVA decide por todas.
 */
async function hubRouteLocked(db: any, settings: any, ch: any, m: any, logId: number) {
    const number = toZproNumber(m.number) ?? m.number;
    const t0 = Date.now();
    while (!(await db.rpc("hub_try_lock", { p_number: number })).data) {
        if (Date.now() - t0 > 25000) break; // trava presa: segue sem ela
        await sleep(700);
    }
    try {
        await sleep(HUB_DEBOUNCE_MS);
        const sufixo = number.slice(-8);
        const { data: newer } = await db.from("vivaconnect_webhook_logs").select("id, payload")
            .eq("channel_id", ch.id).gt("id", logId).limit(20);
        const chegouOutra = (newer ?? []).some((l: any) => {
            const p = parseWebhook(l.payload);
            return p && !p.fromMe && String(p.number ?? "").endsWith(sufixo);
        });
        return await hubRoute(db, settings, ch, m, chegouOutra);
    } finally {
        await db.from("vivaconnect_hub_locks").delete().eq("number", number);
    }
}

/**
 * Triagem do Hub do Grupo. handled=true → o hub respondeu (perguntou/encaminhou/ignorou) e o
 * webhook para aqui (não vira lead). handled=false → é da Faculdade: segue o fluxo normal
 * levando as falas anteriores da triagem (backlog) pro chat do lead.
 */
async function hubRoute(db: any, settings: any, ch: any, m: any, soAcumular = false): Promise<{ handled: boolean; outcome: string; backlog: HubMsg[]; routingId: number | null }> {
    const number = toZproNumber(m.number) ?? m.number;
    const now = new Date().toISOString();
    const texto = String(m.body ?? "").trim() || "[mídia]";
    const { data: sessao } = await db.from("vivaconnect_hub_routings").select("*")
        .eq("number", number).gte("updated_at", new Date(Date.now() - 7 * 86400_000).toISOString())
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (sessao?.status === "faculdade") return { handled: false, outcome: "", backlog: [], routingId: sessao.id };

    const falaEm = m.sentAt ?? now;
    const msgs: HubMsg[] = [...(sessao?.messages ?? []), { de: "contato", texto, em: falaEm }];
    // resposta do hub sempre DEPOIS da fala (ordem certa no chat, mesmo com relógio do WhatsApp adiantado)
    const hubEm = new Date(Math.max(Date.now(), Date.parse(falaEm) + 1000 || 0)).toISOString();
    const dests = await loadDestinations(db);
    const save = async (patch: Record<string, unknown>) => {
        const row = { channel_id: ch.id, number, contact_name: m.contactName ?? sessao?.contact_name ?? null, messages: msgs, updated_at: now, ...patch };
        if (sessao) { await db.from("vivaconnect_hub_routings").update(row).eq("id", sessao.id); return sessao.id as number; }
        const { data } = await db.from("vivaconnect_hub_routings").insert(row).select("id").single();
        return (data?.id ?? null) as number | null;
    };
    // chegou outra mensagem logo depois: guarda esta no histórico e deixa a próxima decidir
    if (soAcumular) {
        await save(sessao ? {} : { status: "perguntando" });
        return { handled: true, outcome: "hub:aguardando próxima mensagem do contato", backlog: [], routingId: null };
    }
    const plano = await planejar(db, { settings, dests, sessao, texto, nome: m.contactName });
    const enqueue = (channelId: number, kind: string, body: string) =>
        db.from("vivaconnect_outbox").insert({ lead_id: null, channel_id: channelId, kind, number, body });

    if (plano.acao === "faculdade") {
        const id = await save({ status: "faculdade", destination_id: plano.destino.id, metodo: plano.metodo, confianca: plano.confianca, motivo: plano.motivo });
        return { handled: false, outcome: "", backlog: msgs.slice(0, -1), routingId: id };
    }
    if (plano.acao === "encaminhar") {
        await enqueue(ch.id, "hub_redirect", plano.redirect);
        msgs.push({ de: "hub", texto: plano.redirect, em: hubEm });
        if (plano.forward && plano.destino.channel_id) await enqueue(plano.destino.channel_id, "hub_forward", plano.forward);
        await save({ status: "encaminhado", destination_id: plano.destino.id, metodo: plano.metodo, confianca: plano.confianca, motivo: plano.motivo, redirected_at: now });
        await kickOutbox();
        return { handled: true, outcome: `hub:encaminhado → ${plano.destino.nome}${plano.forward ? " (+ canal da empresa avisado)" : ""}`, backlog: [], routingId: null };
    }
    if (plano.acao === "encaminhar_fila") {
        await enqueue(ch.id, "hub_redirect", plano.aviso);
        msgs.push({ de: "hub", texto: plano.aviso, em: hubEm });
        // move o ticket pra fila do Z-PRO da outra empresa (mesmo número) — dali pra frente o
        // check de ticketQueueId lá em cima já ignora essa conversa pra sempre, mesmo sem
        // sessão de hub (equipe de lá assume direto pelo painel).
        if (m.ticketId) {
            const { data: tok } = await db.from("vivaconnect_channels").select("api_id, api_token").eq("id", ch.id).single();
            const r = await zpro(settings.base_url, tok, "/updateticketinfo", { ticketId: Number(m.ticketId), queueId: plano.destino.zpro_queue_id });
            if (!r.ok) console.error(`vivaconnect-webhook: mover ticket ${m.ticketId} pra fila ${plano.destino.zpro_queue_id}:`, zproErr(r.status, r.data));
        }
        await save({ status: "encaminhado", destination_id: plano.destino.id, metodo: plano.metodo, confianca: plano.confianca, motivo: plano.motivo, redirected_at: now });
        await kickOutbox();
        return { handled: true, outcome: `hub:fila do Z-PRO → ${plano.destino.nome}`, backlog: [], routingId: null };
    }
    if (plano.acao === "perguntar") {
        await enqueue(ch.id, "hub_ask", plano.texto);
        msgs.push({ de: "hub", texto: plano.texto, em: hubEm });
        await save({ status: "perguntando", menus: (sessao?.menus ?? 0) + 1, motivo: plano.motivo });
        await kickOutbox();
        return { handled: true, outcome: "hub:pergunta enviada", backlog: [], routingId: null };
    }
    await save({});
    return { handled: true, outcome: `hub:ignorado (${plano.motivo})`, backlog: [], routingId: null };
}

