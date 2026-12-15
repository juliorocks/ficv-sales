// matricula-aceite — endpoint PÚBLICO (sem JWT) do fluxo de matrícula interna: dados do aluno -> contrato na tela -> aceite.
//   oferta   { oferta_id|slug }                 -> dados públicos da oferta (só ativa e completa)
//   iniciar  { oferta_id, aluno, responsavel?, responsavel_e_aluno, cupom_pct? }
//                                               -> cria a matrícula (aguardando_aceite) e devolve o contrato preenchido + hash
//   aceitar  { matricula_id, texto_hash, concordo, papel? }
//                                               -> renderiza DE NOVO no servidor, confere o hash que o aluno viu, grava o aceite
//                                                  (IP, agente, texto exato), gera o PDF com comprovante e guarda no bucket `contratos`
//   retomar  { matricula_id }                   -> estado de uma matrícula em aberto (link de carrinho abandonado)
//   pdf      { matricula_id }                   -> link temporário do PDF (só depois do aceite)
// O texto aceito é sempre o renderizado aqui (a regra é a mesma do navegador: _shared/contratoRender.ts).
import { pg } from "../_shared/db.ts";
import { DadosContrato, montarVariaveis, OfertaContrato, Pessoa, renderContrato } from "../_shared/contratoRender.ts";
import { gerarPdfContrato } from "../_shared/contratoPdf.ts";
import { registrarDocumento } from "../_shared/documento.ts";
import { cpfMascara } from "../_shared/contratoRender.ts";
import { emailAssinou } from "../_shared/matricula.ts";

const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");

function cpfOk(c: string): boolean {
    const d = c.replace(/\D/g, "");
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    for (const t of [9, 10]) {
        let s = 0; for (let i = 0; i < t; i++) s += Number(d[i]) * (t + 1 - i);
        if (((s * 10) % 11) % 10 !== Number(d[t])) return false;
    }
    return true;
}
const str = (x: unknown, max = 200) => String(x ?? "").trim().slice(0, max);

/** idade completa em anos hoje (data AAAA-MM-DD) */
function idade(nasc: string): number {
    const [a, m, d] = nasc.split("-").map(Number);
    const h = new Date();
    return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0);
}

function limparPessoa(p: any, rotulo: string): Pessoa {
    const nome = str(p?.nome, 150).replace(/\s+/g, " ");
    if (nome.split(" ").length < 2) throw new Error(`${rotulo}: informe o nome completo.`);
    const cpf = str(p?.cpf, 20).replace(/\D/g, "");
    if (!cpfOk(cpf)) throw new Error(`${rotulo}: CPF inválido.`);
    const email = str(p?.email, 150).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`${rotulo}: e-mail inválido.`);
    const telefone = str(p?.telefone, 30).replace(/\D/g, "");
    if (telefone.length < 10 || telefone.length > 13) throw new Error(`${rotulo}: telefone inválido (DDD + número).`);
    const cep = str(p?.cep, 12).replace(/\D/g, "");
    if (cep.length !== 8) throw new Error(`${rotulo}: CEP inválido.`);
    const nasc = str(p?.nascimento, 10);
    const dn = /^\d{4}-\d{2}-\d{2}$/.test(nasc) ? new Date(nasc + "T12:00:00Z") : null;
    if (!dn || isNaN(dn.getTime()) || dn.getTime() > Date.now() || idade(nasc) > 110) throw new Error(`${rotulo}: informe a data de nascimento.`);
    const out: Pessoa = { nome, cpf, email, telefone, cep };
    (out as any).nascimento = nasc;
    for (const k of ["logradouro", "numero", "complemento", "bairro", "cidade", "uf"] as const) out[k] = str(p?.[k], 120);
    if (!out.logradouro || !out.numero || !out.bairro || !out.cidade || !out.uf) throw new Error(`${rotulo}: preencha o endereço completo.`);
    return out;
}

function ofertaDeLinha(x: any): OfertaContrato {
    return {
        curso: x.nome, turma: x.nome, semestre_letivo: x.semestre_letivo ?? "", periodo_letivo: x.periodo_letivo ?? "", turno: x.turno ?? "",
        modalidade: x.modalidade ?? "", carga_horaria: x.carga_horaria, nivel: x.nivel, data_inicio: x.data_inicio ?? "", data_termino: x.data_termino ?? "",
        valor_total: x.valor_total == null ? null : Number(x.valor_total), num_parcelas: x.num_parcelas,
        valor_parcela: x.valor_parcela == null ? null : Number(x.valor_parcela), dia_vencimento: x.dia_vencimento,
        pontualidade_pct: x.desconto_pontualidade_pct == null ? null : Number(x.desconto_pontualidade_pct),
        min_alunos: x.min_alunos, prazo_min_alunos: x.prazo_min_alunos, prazo_restituicao_dias: x.prazo_restituicao_dias,
    };
}
const TOKEN_CAND = /^[a-f0-9]{64}$/;
const COLS = "id,slug,nome,nivel,modalidade,turno,carga_horaria,semestre_letivo,periodo_letivo,data_inicio,data_termino,valor_total,num_parcelas,valor_parcela,dia_vencimento,desconto_pontualidade_pct,min_alunos,prazo_min_alunos,prazo_restituicao_dias,vagas,ativo,empresa,valor_matricula,exige_ingresso";

/** Modelo publicado mais novo; sem nenhum publicado usa o rascunho mais novo (marcado como teste no comprovante). */
async function modeloVigente(db: any, empresa: string) {
    const { data } = await db.from("contrato_modelos").select("id,titulo,corpo,anexos,hash,versao,publicado_em")
        .eq("empresa", empresa).eq("codigo", "prestacao-servicos-educacionais").order("publicado_em", { ascending: false, nullsFirst: false }).order("versao", { ascending: false }).limit(1);
    return data?.[0] ?? null;
}

function renderTudo(modelo: any, d: DadosContrato) {
    const v = montarVariaveis(d);
    const c = renderContrato(modelo.corpo, v);
    const anexos = (modelo.anexos ?? []).map((a: any) => renderContrato(a.corpo, v));
    const textos = [c.texto, ...anexos.map((a: any) => a.texto)];
    const faltando = [...new Set([...c.faltando, ...anexos.flatMap((a: any) => a.faltando)])];
    return { textos, faltando };
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const db = pg();
    try {
        const body = await req.json().catch(() => ({}));
        const acao = body.action;

        if (acao === "oferta") {
            let q = db.from("mat_ofertas").select(COLS).eq("ativo", true);
            q = UUID.test(str(body.oferta_id)) ? q.eq("id", body.oferta_id) : q.eq("slug", str(body.slug, 80));
            const { data: o } = await q.maybeSingle();
            if (!o) return j({ error: "Matrícula indisponível para este curso." }, 404);
            // candidato aprovado no processo seletivo: devolve os dados para preencher o formulário
            let candidato: any = null;
            if (TOKEN_CAND.test(str(body.cand, 80))) {
                const { data: c } = await db.from("cand_candidatos").select("nome,cpf,email,telefone,nascimento,status,enem_status").eq("token", body.cand).maybeSingle();
                if (c) candidato = { nome: c.nome, cpf: c.cpf, email: c.email, telefone: c.telefone, nascimento: c.nascimento, aprovado: c.status === "aprovado" || c.enem_status === "aprovado" };
            }
            return j({ exige_ingresso: !!o.exige_ingresso && o.nivel === "graduacao", candidato, oferta: { id: o.id, nome: o.nome, nivel: o.nivel, modalidade: o.modalidade, turno: o.turno, semestre_letivo: o.semestre_letivo,
                data_inicio: o.data_inicio, valor_total: o.valor_total, num_parcelas: o.num_parcelas, valor_parcela: o.valor_parcela, dia_vencimento: o.dia_vencimento } });
        }

        if (acao === "polos") {
            // polos onde o aluno pode estudar (com coordenadas da cidade para achar os mais próximos pelo CEP)
            const { data } = await db.from("polos").select("codigo,nome,cidade,uf,latitude,longitude,site_endereco").eq("ativo", true).order("nome");
            return j({ polos: (data ?? []).map((p: any) => ({ codigo: p.codigo, nome: p.nome, cidade: p.cidade, uf: p.uf, lat: p.latitude == null ? null : Number(p.latitude), lng: p.longitude == null ? null : Number(p.longitude), endereco: p.site_endereco ?? null })) });
        }

        if (acao === "iniciar") {
            if (!UUID.test(str(body.oferta_id))) return j({ error: "Oferta inválida." }, 400);
            const { data: o } = await db.from("mat_ofertas").select(COLS).eq("id", body.oferta_id).eq("ativo", true).maybeSingle();
            if (!o) return j({ error: "Matrícula indisponível para este curso." }, 404);
            if (o.valor_total == null || !o.num_parcelas || o.valor_parcela == null || !o.dia_vencimento) return j({ error: "Oferta sem valores cadastrados." }, 409);

            // oferta com processo seletivo: só inicia quem foi aprovado (redação ou ENEM) e com o mesmo CPF
            let candidatoId: string | null = null;
            if (o.exige_ingresso && o.nivel === "graduacao") {
                if (!TOKEN_CAND.test(str(body.cand, 80))) return j({ error: "Este curso exige aprovação no processo seletivo antes da matrícula.", exige_ingresso: true }, 403);
                const { data: c } = await db.from("cand_candidatos").select("id,cpf,status,enem_status").eq("token", body.cand).maybeSingle();
                if (!c || !(c.status === "aprovado" || c.enem_status === "aprovado")) return j({ error: "Você ainda não foi aprovado(a) no processo seletivo.", exige_ingresso: true }, 403);
                if (String(body.aluno?.cpf ?? "").replace(/\D/g, "") !== c.cpf) return j({ error: "O CPF do aluno deve ser o mesmo da inscrição no processo seletivo." }, 400);
                candidatoId = c.id;
            } else if (TOKEN_CAND.test(str(body.cand, 80))) {
                const { data: c } = await db.from("cand_candidatos").select("id,cpf").eq("token", body.cand).maybeSingle();
                if (c && String(body.aluno?.cpf ?? "").replace(/\D/g, "") === c.cpf) candidatoId = c.id;
            }
            const eAluno = body.responsavel_e_aluno !== false;
            let aluno: Pessoa, resp: Pessoa | null = null;
            try {
                aluno = limparPessoa(body.aluno, "Aluno");
                if (!eAluno) resp = limparPessoa(body.responsavel, "Responsável financeiro");
                // Regras de idade: o responsável financeiro e quem assina o contrato precisa ser maior de idade.
                // Gancho para a consulta oficial do CPF (Receita/Serpro): quando houver provedor, validar nome, nascimento e situação aqui.
                if (eAluno && idade((aluno as any).nascimento) < 18) return j({ error: "Aluno menor de 18 anos precisa de um responsável financeiro maior de idade. Desmarque \"Eu mesmo sou o responsável financeiro\" e informe os dados dele." }, 400);
                if (resp && idade((resp as any).nascimento) < 18) return j({ error: "O responsável financeiro precisa ter 18 anos ou mais." }, 400);
                if (resp && resp.cpf === aluno.cpf) return j({ error: "O CPF do responsável é o mesmo do aluno. Marque \"Eu mesmo sou o responsável financeiro\"." }, 400);
            } catch (e) { return j({ error: (e as Error).message }, 400); }
            // polo onde o aluno vai estudar e fazer provas presenciais (obrigatório quando há polos cadastrados)
            let poloEstudo: { id: string; nome: string; cidade: string | null; uf: string | null } | null = null;
            const codEstudo = str(body.polo_estudo, 40).toLowerCase();
            if (/^[a-z0-9][a-z0-9-]{1,38}$/.test(codEstudo)) {
                const { data: pe } = await db.from("polos").select("id,nome,cidade,uf").eq("codigo", codEstudo).eq("ativo", true).maybeSingle();
                poloEstudo = pe ?? null;
            }
            if (!poloEstudo) {
                const { count } = await db.from("polos").select("id", { count: "exact", head: true }).eq("ativo", true);
                if ((count ?? 0) > 0) return j({ error: "Escolha o polo onde você vai estudar." }, 400);
            }
            const cupomPct = body.cupom_pct == null || body.cupom_pct === "" ? null : Number(body.cupom_pct);
            if (cupomPct != null && !(cupomPct > 0 && cupomPct <= 100)) return j({ error: "Cupom inválido." }, 400);

            const modelo = await modeloVigente(db, o.empresa);
            if (!modelo) return j({ error: "Contrato não cadastrado." }, 409);

            const oferta = { ...ofertaDeLinha(o), valor_matricula: o.valor_matricula == null ? null : Number(o.valor_matricula) };
            const dataRef = new Date().toISOString();
            const base = /^https:\/\/[a-z0-9.-]+\.(cidadeviva\.org|ficv\.edu\.br|vercel\.app)$/i.test(str(body.base, 100)) ? str(body.base, 100) : null;
            const condicoes = { oferta, cupom_pct: cupomPct, data_ref: dataRef, modelo_id: modelo.id, modelo_rascunho: !modelo.publicado_em, slug: o.slug ?? null, base_url: base, polo_estudo: poloEstudo };

            // já existe matrícula desta pessoa nesta oferta? retoma em vez de duplicar
            const { data: ja } = await db.from("mat_matriculas").select("id,numero,status,criado_em").eq("oferta_id", o.id).eq("aluno->>cpf", aluno.cpf).in("status", ["aguardando_aceite", "aguardando_pagamento", "ativa"]).maybeSingle();
            if (ja?.status === "ativa") return j({ error: "Você já está matriculado(a) neste curso. Acesse o Portal do Aluno." }, 409);
            if (ja?.status === "aguardando_pagamento") return j({ matricula_id: ja.id, numero: ja.numero, ja_assinada: true });
            let m: { id: string; numero: number };
            if (ja) {
                const { error } = await db.from("mat_matriculas").update({ aluno, responsavel: resp, responsavel_e_aluno: eAluno, condicoes, cupom: cupomPct == null ? null : String(cupomPct), polo_estudo_id: poloEstudo?.id ?? null, atualizado_em: dataRef }).eq("id", ja.id).eq("status", "aguardando_aceite");
                if (error) return j({ error: "Não foi possível retomar a matrícula." }, 500);
                m = ja;
            } else {
                // link de polo (?polo=codigo): a venda fica atribuída ao polo; código inexistente ou polo inativo é ignorado
                let poloId: string | null = null;
                const cod = str(body.polo, 40).toLowerCase();
                if (/^[a-z0-9][a-z0-9-]{1,38}$/.test(cod)) {
                    const { data: po } = await db.from("polos").select("id").eq("codigo", cod).eq("ativo", true).maybeSingle();
                    poloId = po?.id ?? null;
                }
                const { data, error } = await db.from("mat_matriculas").insert({ oferta_id: o.id, aluno, responsavel: resp, responsavel_e_aluno: eAluno, condicoes, cupom: cupomPct == null ? null : String(cupomPct), polo_id: poloId, polo_estudo_id: poloEstudo?.id ?? null, candidato_id: candidatoId }).select("id,numero").single();
                if (error) return j({ error: "Não foi possível iniciar a matrícula." }, 500);
                m = data;
            }

            const { textos, faltando } = renderTudo(modelo, { aluno, responsavel: resp, responsavel_e_aluno: eAluno, oferta, matricula_numero: m.numero, cupom_pct: cupomPct, data: new Date(dataRef) });
            const hash = await sha256(textos.join("\n\n=====\n\n"));
            return j({ matricula_id: m.id, numero: m.numero, titulo: modelo.titulo, textos, hash, faltando, teste: !modelo.publicado_em });
        }

        if (acao === "retomar") {
            if (!UUID.test(str(body.matricula_id))) return j({ error: "Link inválido." }, 400);
            const { data: m } = await db.from("mat_matriculas").select("*").eq("id", body.matricula_id).maybeSingle();
            if (!m || m.status === "expirada" || m.status === "cancelada") return j({ error: "Esta matrícula não está mais disponível. Comece uma nova." }, 404);
            if (m.status !== "aguardando_aceite") return j({ estado: m.status, numero: m.numero, oferta: { nome: m.condicoes?.oferta?.curso } });
            const cond = m.condicoes;
            const { data: modelo } = await db.from("contrato_modelos").select("id,titulo,corpo,anexos,hash,versao,publicado_em,empresa").eq("id", cond.modelo_id).single();
            const { textos, faltando } = renderTudo(modelo, { aluno: m.aluno, responsavel: m.responsavel, responsavel_e_aluno: m.responsavel_e_aluno, oferta: cond.oferta, matricula_numero: m.numero, cupom_pct: cond.cupom_pct, data: new Date(cond.data_ref) });
            const hash = await sha256(textos.join("\n\n=====\n\n"));
            return j({ estado: "aguardando_aceite", matricula_id: m.id, numero: m.numero, titulo: modelo.titulo, textos, hash, faltando, teste: !modelo.publicado_em, aluno: m.aluno, responsavel: m.responsavel, responsavel_e_aluno: m.responsavel_e_aluno });
        }

        if (acao === "aceitar" || acao === "pdf") {
            if (!UUID.test(str(body.matricula_id))) return j({ error: "Matrícula inválida." }, 400);
            const { data: m } = await db.from("mat_matriculas").select("*").eq("id", body.matricula_id).maybeSingle();
            if (!m) return j({ error: "Matrícula não encontrada." }, 404);

            if (acao === "pdf") {
                const { data: ac } = await db.from("contrato_aceites").select("pdf_path").eq("matricula_id", m.id).not("pdf_path", "is", null).limit(1).maybeSingle();
                if (!ac?.pdf_path) return j({ error: "Contrato ainda não assinado." }, 404);
                // devolve o arquivo (o link assinado do Storage aponta para o endereço interno do servidor)
                const { data: arq } = await db.storage.from("contratos").download(ac.pdf_path);
                if (!arq) return j({ error: "PDF indisponível." }, 404);
                return new Response(await arq.arrayBuffer(), { headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="contrato-${m.numero}.pdf"` } });
            }

            if (body.concordo !== true) return j({ error: "É preciso concordar com o contrato." }, 400);
            if (m.status !== "aguardando_aceite") return j({ error: "Esta matrícula já foi assinada ou não está mais disponível." }, 409);
            if (Date.now() - new Date(m.criado_em).getTime() > 14 * 86400_000) return j({ error: "Esta matrícula expirou. Comece de novo." }, 410);

            const cond = m.condicoes;
            const { data: modelo } = await db.from("contrato_modelos").select("id,titulo,corpo,anexos,hash,versao,publicado_em,empresa").eq("id", cond.modelo_id).single();
            const { textos, faltando } = renderTudo(modelo, { aluno: m.aluno, responsavel: m.responsavel, responsavel_e_aluno: m.responsavel_e_aluno, oferta: cond.oferta, matricula_numero: m.numero, cupom_pct: cond.cupom_pct, data: new Date(cond.data_ref) });
            if (faltando.length) return j({ error: "Contrato com dados faltando: " + faltando.join(", ") }, 409);
            const textoAceito = textos.join("\n\n=====\n\n");
            const hash = await sha256(textoAceito);
            if (str(body.texto_hash, 80) !== hash) return j({ error: "O contrato mudou desde que foi exibido. Recarregue e leia de novo." }, 409);

            const papel = m.responsavel_e_aluno ? "aluno" : (body.papel === "aluno" ? "aluno" : "responsavel");
            const quem: Pessoa = papel === "responsavel" && m.responsavel ? m.responsavel : m.aluno;
            const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "").split(",")[0].trim();
            const agente = str(req.headers.get("user-agent"), 300);
            const aceitoEm = new Date().toISOString();

            const { data: ins, error: eIns } = await db.from("contrato_aceites").insert({
                matricula_id: m.id, modelo_id: modelo.id, papel, nome: quem.nome, cpf: quem.cpf, email: quem.email, ip, user_agent: agente,
                aceito_em: aceitoEm, texto: textoAceito, texto_hash: hash,
            }).select("id").single();
            if (eIns) return j({ error: "Não foi possível registrar o aceite." }, 500);
            await db.from("mat_matriculas").update({ status: "aguardando_pagamento", atualizado_em: aceitoEm }).eq("id", m.id).eq("status", "aguardando_aceite");

            // código público de verificação (documentos_emitidos): amarra o registro ao texto aceito (texto_hash); falha aqui não desfaz o aceite
            let autenticidade: { codigo: string; hash: string; url: string } | undefined;
            try {
                const reg = await registrarDocumento(db, {
                    tipo: "contrato_matricula", alunoId: null, alunoNome: String(m.aluno?.nome ?? quem.nome ?? ""), curso: String(cond.oferta?.nome ?? cond.oferta?.curso ?? "") || null,
                    conteudo: { matricula_numero: m.numero, modelo: `${modelo.titulo} - versão ${modelo.versao}`, modelo_hash: modelo.hash, texto_hash: hash, assinante: quem.nome, papel, aceito_em: aceitoEm, rascunho: !modelo.publicado_em },
                    emitidoPorNome: `${quem.nome} (aceite eletrônico)`, ip, agente,
                });
                if (reg.ok) autenticidade = { codigo: reg.codigo, hash: reg.hash, url: `${cond.base_url ?? ""}/verificar/${reg.codigo}` };
            } catch (e) { console.error("documento:", (e as Error).message); }

            // PDF: falha aqui não desfaz o aceite (já gravado e imutável); dá para gerar de novo depois
            let pdfOk = false;
            try {
                const pdf = await gerarPdfContrato(textos, modelo.titulo, {
                    numero: m.numero, modelo: `${modelo.titulo} - versão ${modelo.versao}`, modeloHash: modelo.hash, rascunho: !modelo.publicado_em,
                    nome: quem.nome, cpf: cpfMascara(quem.cpf), email: quem.email, papel, ip, agente, aceitoEm, textoHash: hash, autenticidade,
                });
                const caminho = `${m.numero}/contrato-${m.numero}.pdf`;
                const { error: eUp } = await db.storage.from("contratos").upload(caminho, pdf, { contentType: "application/pdf", upsert: true });
                if (!eUp) { await db.from("contrato_aceites").update({ pdf_path: caminho }).eq("id", ins.id); pdfOk = true; }
                else console.error("upload pdf:", eUp.message);
            } catch (e) { console.error("pdf:", (e as Error).message); }

            await emailAssinou(m);
            return j({ ok: true, numero: m.numero, aceito_em: aceitoEm, hash, pdf: pdfOk });
        }

        return j({ error: "Ação inválida." }, 400);
    } catch (e) {
        console.error("matricula-aceite:", (e as Error).message);
        return j({ error: "Erro interno." }, 500);
    }
});
