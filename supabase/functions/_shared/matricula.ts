// Matrícula interna: lembretes de carrinho abandonado, confirmação de pagamento (vira aluno) e e-mails.
// O e-mail NÃO leva o contrato anexado: avisa que ele fica no Portal do Aluno, em Cadastro (decisão do usuário).
import { emailLayout, escHtml, portalUrl, sendEmail } from "./email.ts";
import { findAlunoByCpf, fmtCpf } from "./aluno.ts";

/** Horas de espera antes de cada lembrete (contadas do último lembrete ou da última ação do aluno). */
export const ESPERA_HORAS = [2, 24, 72, 96];
const primeiro = (n: string) => (n || "").trim().split(/\s+/)[0] || "";
const hojeBr = () => new Date(Date.now() - 3 * 3600_000);
/** Não manda e-mail de madrugada (21h–7h de Brasília). */
export const horarioOk = () => { const h = hojeBr().getUTCHours(); return h >= 7 && h < 21; };

export function linkRetomar(m: any): string | null {
    const c = m.condicoes ?? {};
    return c.base_url && c.slug ? `${c.base_url}/matricula/${c.slug}?m=${m.id}` : null;
}

export function textoLembrete(m: any, n: number): { assunto: string; corpo: string; cta: string } {
    const c = m.condicoes?.oferta?.curso ?? "seu curso";
    const nome = primeiro(m.aluno?.nome);
    const assinou = m.status === "aguardando_pagamento";
    if (!assinou) {
        const T = [
            { assunto: `${nome}, falta pouco para concluir sua matrícula`, corpo: `Você começou sua matrícula em <b>${escHtml(c)}</b> e ainda falta ler e assinar o contrato. Seus dados já estão salvos: é só continuar de onde parou.` },
            { assunto: `Sua vaga em ${c} ainda está reservada`, corpo: `Percebemos que sua matrícula em <b>${escHtml(c)}</b> não foi concluída. Leva poucos minutos: você revisa o contrato e assina na tela.` },
            { assunto: `${nome}, podemos ajudar com sua matrícula?`, corpo: `Sua matrícula em <b>${escHtml(c)}</b> segue em aberto. Se ficou alguma dúvida, é só responder pelo WhatsApp da FICV. Para continuar, use o botão abaixo.` },
            { assunto: `Última chamada: matrícula em ${c}`, corpo: `Este é o último aviso sobre sua matrícula em <b>${escHtml(c)}</b>. Depois disso, o cadastro em aberto será encerrado e será preciso começar de novo.` },
        ];
        return { ...T[Math.min(n, 3)], cta: "Continuar minha matrícula" };
    }
    const T = [
        { assunto: `${nome}, seu contrato está assinado: falta o pagamento`, corpo: `Recebemos seu contrato assinado de <b>${escHtml(c)}</b> (matrícula nº ${m.numero}). Falta apenas o pagamento para confirmar sua matrícula. Assim que for confirmado, seu acesso ao Portal do Aluno é liberado.` },
        { assunto: `Falta só o pagamento da sua matrícula em ${c}`, corpo: `Sua matrícula nº ${m.numero} em <b>${escHtml(c)}</b> está pronta, aguardando o pagamento. Depois da confirmação, o contrato assinado fica no Portal do Aluno, na área <b>Cadastro</b>, para baixar quando quiser.` },
        { assunto: `${nome}, sua matrícula em ${c} ainda não foi confirmada`, corpo: `Seu contrato está assinado, mas sem o pagamento a matrícula nº ${m.numero} não é efetivada. Se precisar de ajuda, responda pelo WhatsApp da FICV.` },
        { assunto: `Última chamada: confirme sua matrícula em ${c}`, corpo: `Último aviso: a matrícula nº ${m.numero} em <b>${escHtml(c)}</b> será encerrada se o pagamento não for feito. Para confirmar, use o botão abaixo.` },
    ];
    return { ...T[Math.min(n, 3)], cta: "Finalizar minha matrícula" };
}

/** Envia o próximo lembrete (manual ou automático) e registra. */
export async function enviarLembrete(db: any, m: any): Promise<{ ok: boolean; error?: string }> {
    const email = m.aluno?.email;
    const link = linkRetomar(m);
    if (!email) return { ok: false, error: "Sem e-mail." };
    if (!link) return { ok: false, error: "Matrícula sem link de retomada." };
    const t = textoLembrete(m, m.lembretes);
    const r = await sendEmail(email, t.assunto, emailLayout(t.assunto, `<p>Olá, ${escHtml(primeiro(m.aluno.nome))}.</p><p>${t.corpo}</p>`, { label: t.cta, url: link }));
    if (!r.ok) return { ok: false, error: r.error };
    await db.from("mat_matriculas").update({ lembretes: m.lembretes + 1, ultimo_lembrete_em: new Date().toISOString() }).eq("id", m.id);
    return { ok: true };
}

/** E-mail logo depois da assinatura: o contrato não vai anexado, fica no Portal depois do pagamento. */
export async function emailAssinou(m: any): Promise<void> {
    const email = m.aluno?.email; if (!email) return;
    const c = m.condicoes?.oferta?.curso ?? "seu curso";
    const link = linkRetomar(m);
    const corpo = `<p>Olá, ${escHtml(primeiro(m.aluno.nome))}.</p><p>Recebemos o aceite do seu contrato de <b>${escHtml(c)}</b> (matrícula nº ${m.numero}).</p>
<p>Falta o pagamento para confirmar sua matrícula. Quando for confirmado, liberamos seu acesso ao <b>Portal do Aluno</b> e o contrato assinado ficará lá, na área <b>Cadastro</b>, para você baixar quando quiser.</p>`;
    await sendEmail(email, "Contrato recebido: falta o pagamento", emailLayout("Contrato recebido", corpo, link ? { label: "Ir para o pagamento", url: link } : undefined)).catch(() => {});
}

/** Pagamento confirmado: a matrícula vira ativa e a pessoa vira aluno (conta do Portal). Idempotente. */
export async function confirmarPagamento(db: any, id: string, forma: string, pag?: { modo: "matricula" | "total"; valor: number; desconto_pct?: number }): Promise<{ ok: boolean; error?: string; conta_nova?: boolean }> {
    const { data: m } = await db.from("mat_matriculas").select("*").eq("id", id).maybeSingle();
    if (!m) return { ok: false, error: "Matrícula não encontrada." };
    if (m.status === "ativa") return { ok: true };
    if (m.status !== "aguardando_pagamento") return { ok: false, error: "O contrato ainda não foi assinado (ou a matrícula foi encerrada)." };
    const d = String(m.aluno.cpf).replace(/\D/g, "");
    const nivel = m.condicoes?.oferta?.nivel ?? null;

    let contaNova = false;
    let existente = await findAlunoByCpf(db, d);
    if (!existente) {
        let uid: string | null = null, criouLogin = false;
        const email = `${d}@aluno.ficv.br`;
        const { data: criado, error } = await db.auth.admin.createUser({ email, password: d, email_confirm: true, user_metadata: { nome: m.aluno.nome, matricula: m.numero } });
        if (criado?.user) { uid = criado.user.id; criouLogin = true; }
        else if (/already|registered|exists/i.test(error?.message ?? "")) {
            // login órfão (sem cadastro em alunos, ex.: veio da cópia do banco): reaproveita e volta ao acesso inicial (senha = CPF)
            const { data: antigo } = await db.rpc("mat_auth_id_por_email", { p_email: email });
            if (antigo) {
                const { error: pErr } = await db.auth.admin.updateUserById(antigo as string, { password: d, email_confirm: true });
                if (!pErr) uid = antigo as string;
            }
        }
        if (!uid) return { ok: false, error: `Não foi possível criar o acesso: ${error?.message ?? "erro"}` };
        const { error: iErr } = await db.from("alunos").insert({ id: uid, cpf: fmtCpf(d), nome: m.aluno.nome, email: m.aluno.email ?? "", telefone: m.aluno.telefone ?? null, nivel, must_change_password: true });
        if (iErr) { if (criouLogin) await db.auth.admin.deleteUser(uid); return { ok: false, error: "Não foi possível salvar o aluno." }; }
        contaNova = true;
    }
    const agora = new Date().toISOString();
    const { error: uErr } = await db.from("mat_matriculas").update({ status: "ativa", pago_em: agora, forma_pagamento: forma, atualizado_em: agora }).eq("id", id).eq("status", "aguardando_pagamento");
    if (uErr) return { ok: false, error: "Não foi possível atualizar a matrícula." };
    await lancarFinanceiro(db, m, forma, pag);

    if (m.aluno.email) {
        const portal = await portalUrl();
        const c = m.condicoes?.oferta?.curso ?? "seu curso";
        const acesso = contaNova
            ? `<p><b>Como entrar:</b> acesse o Portal e use o seu <b>CPF (só números)</b> como usuário e, no primeiro acesso, também como senha. Você vai escolher uma senha nova em seguida.</p>`
            : `<p>Entre no Portal com o seu acesso de sempre.</p>`;
        const corpo = `<p>Olá, ${escHtml(primeiro(m.aluno.nome))}. Seu pagamento foi confirmado e sua matrícula em <b>${escHtml(c)}</b> (nº ${m.numero}) está ativa. Seja bem-vindo(a)!</p>${acesso}
<p>Seu <b>contrato assinado</b> não vai anexado a este e-mail: ele fica no Portal do Aluno, na área <b>Cadastro</b>, e você pode baixar quando quiser.</p>`;
        await sendEmail(m.aluno.email, "Matrícula confirmada: bem-vindo(a) à FICV", emailLayout("Matrícula confirmada", corpo, { label: "Abrir o Portal do Aluno", url: portal })).catch(() => {});
    }
    return { ok: true, conta_nova: contaNova };
}

const isoDia = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Lança as parcelas da matrícula no financeiro (mat_parcelas), que o Portal do Aluno mostra. Idempotente.
 *  - pagou só a matrícula (padrão, inclusive baixa manual): parcela 1 = Matrícula, quitada; 2..N pendentes, vencendo no dia
 *    da oferta, a partir do mês seguinte;
 *  - pagou o semestre/curso todo: as N parcelas quitadas, o valor pago rateado entre elas.
 */
export async function lancarFinanceiro(db: any, m: any, forma: string, pag?: { modo: "matricula" | "total"; valor: number; desconto_pct?: number }) {
    const { count } = await db.from("mat_parcelas").select("id", { count: "exact", head: true }).eq("matricula_id", m.id);
    if ((count ?? 0) > 0) return;
    const of = m.condicoes?.oferta ?? {};
    const vm = Number(of.valor_matricula ?? 0);
    const sep = vm > 0; // matrícula do plano: cobrança à parte, e as N mensalidades vêm depois dela
    const nMens = Math.max(1, Number(of.num_parcelas ?? 1));
    const n = nMens + (sep ? 1 : 0);
    const v = Number(of.valor_parcela ?? 0);
    const valorDe = (i: number) => (sep && i === 1 ? vm : v);
    const dia = Math.min(28, Math.max(1, Number(of.dia_vencimento ?? 10)));
    const hoje = isoDia(new Date());
    const modo = pag?.modo ?? "matricula";
    const pct = pag?.desconto_pct ?? null;
    const base = new Date();
    const linhas: any[] = [];
    if (modo === "total") {
        const pago = Number(pag?.valor ?? (sep ? vm + v * nMens : v * n));
        const cada = Math.floor((pago / n) * 100) / 100;
        for (let i = 1; i <= n; i++) {
            const venc = i === 1 ? hoje : isoDia(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + (i - 1), dia)));
            linhas.push({ matricula_id: m.id, numero: i, categoria: i === 1 ? "Matrícula" : "Mensalidade", vencimento: venc, valor: valorDe(i), valor_pago: i === n ? Math.round((pago - cada * (n - 1)) * 100) / 100 : cada, data_pagamento: hoje, situacao: "Quitada", forma, desconto_pct: pct });
        }
    } else {
        linhas.push({ matricula_id: m.id, numero: 1, categoria: "Matrícula", vencimento: hoje, valor: valorDe(1), valor_pago: Number(pag?.valor ?? valorDe(1)), data_pagamento: hoje, situacao: "Quitada", forma, desconto_pct: pct });
        for (let i = 2; i <= n; i++) {
            linhas.push({ matricula_id: m.id, numero: i, categoria: "Mensalidade", vencimento: isoDia(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + (i - 1), dia))), valor: v, situacao: "Pendente" });
        }
    }
    const { error } = await db.from("mat_parcelas").insert(linhas);
    if (error) console.error("lancarFinanceiro:", error.message);
}
