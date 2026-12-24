#!/usr/bin/env node
// Sync Sponte CRM → Supabase (Postgres via PostgREST)
// Uso: node scripts/sync-sponte.mjs [full|matriculas|parcelas|abertas|contatos|alunos|historico|moodle|fotos|cursos|professores] [start_date] [end_date]

import { pgUpsert, pgEnabled, pgRpc } from './lib/pg-mirror.mjs';


const SPONTE_URL = 'https://api.sponteeducacional.net.br/WSAPIEdu.asmx';
const SPONTE_NS  = 'http://api.sponteeducacional.net.br/';
// SPONTE_EMPRESA=escola usa a conta da Escola (489164) e grava só nas tabelas escola_* (nunca mistura com a Faculdade).
const ESCOLA = process.env.SPONTE_EMPRESA === 'escola';
const PFX = ESCOLA ? 'escola_' : '';
const CHAVE_TOKEN = ESCOLA ? 'SPONTE_ESCOLA_TOKEN' : 'SPONTE_TOKEN';
const CODIGO_CLIENTE = ESCOLA ? 489164 : 489166;
// Token do Sponte: Gestão > Integrações (Supabase Vault). SPONTE_TOKEN no ambiente tem prioridade (só na Faculdade).
async function loadSponteToken() {
    if (!ESCOLA && process.env.SPONTE_TOKEN) return process.env.SPONTE_TOKEN;
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Defina SPONTE_TOKEN ou SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');
    const r = await fetch(`${url}/rest/v1/rpc/integ_get_secret`, {
        method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: CHAVE_TOKEN }),
    });
    const t = await r.json();
    if (!r.ok || !t) throw new Error(`Token do Sponte não encontrado no cofre (HTTP ${r.status})`);
    return t;
}
const TOKEN = await loadSponteToken();

const mode      = process.argv[2] ?? 'full';
const now       = new Date();
const year      = now.getFullYear();
const startDate = process.argv[3] || `${year}-01-01`;
const endDate   = process.argv[4] || `${year}-12-31`;

// ─── SOAP ─────────────────────────────────────────────────────────────────────

function soapEnvelope(method, params) {
    return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
               xmlns:xsd="http://www.w3.org/2001/XMLSchema"
               xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <${method} xmlns="${SPONTE_NS}">
      <nCodigoCliente>${CODIGO_CLIENTE}</nCodigoCliente>
      <sToken>${TOKEN}</sToken>
      ${params}
    </${method}>
  </soap:Body>
</soap:Envelope>`;
}

async function soapCall(method, params) {
    const res = await fetch(SPONTE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': `"${SPONTE_NS}${method}"` },
        body: soapEnvelope(method, params),
    });
    if (!res.ok) throw new Error(`Sponte HTTP ${res.status}`);
    return new TextDecoder('utf-8').decode(await res.arrayBuffer());
}

function extractAll(xml, tag) {
    const re = new RegExp(`<${tag}>(.*?)<\/${tag}>`, 'gs');
    const out = []; let m;
    while ((m = re.exec(xml)) !== null) out.push(m[1]);
    return out;
}

function extractFirst(xml, tag) {
    const m = xml.match(new RegExp(`<${tag}>(.*?)<\/${tag}>`, 's'));
    return m ? m[1] : '';
}

function parseBrDate(s) {
    if (!s) return null;
    const [d, mo, y] = s.split('/');
    if (!d || !mo || !y) return null;
    return `${y}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`;
}

function parseBrNumber(s) {
    if (!s) return 0;
    return parseFloat(s.replace(/\./g,'').replace(',','.')) || 0;
}

// ─── Sync matrículas ──────────────────────────────────────────────────────────

async function syncMatriculas(ini = startDate, fim = endDate) {
    console.log(`  Buscando matrículas ${ini} → ${fim}...`);
    const xml = await soapCall('GetMatriculas',
        `<sParametrosBusca>DataMatricula=${ini.replace(/-/g,'/')} e ${fim.replace(/-/g,'/')}</sParametrosBusca>`);

    const rows = extractAll(xml, 'wsMatricula')
        .filter(r => extractFirst(r, 'ContratoID') !== '0')
        .map(r => ({
            contrato_id:            parseInt(extractFirst(r, 'ContratoID')) || 0,
            aluno_id:               parseInt(extractFirst(r, 'AlunoID')) || 0,
            aluno:                  extractFirst(r, 'Aluno') || null,
            turma_id:               parseInt(extractFirst(r, 'TurmaID')) || null,
            nome_turma:             extractFirst(r, 'NomeTurma') || null,
            nome_curso:             extractFirst(r, 'NomeCurso') || null,
            curso_id:               extractFirst(r, 'CursoID') || null,
            situacao_id:            parseInt(extractFirst(r, 'SituacaoID')) || null,
            situacao:               extractFirst(r, 'Situacao') || null,
            data_matricula:         parseBrDate(extractFirst(r, 'DataMatricula')),
            data_inicio:            parseBrDate(extractFirst(r, 'DataInicio')),
            data_termino:           parseBrDate(extractFirst(r, 'DataTermino')),
            data_encerramento:      parseBrDate(extractFirst(r, 'DataEncerramento')),
            contratante:            extractFirst(r, 'Contratante') || null,
            numero_contrato:        extractFirst(r, 'NumeroContrato') || null,
            financeiro_lancado:     extractFirst(r, 'FinanceiroLancado') || null,
            nome_matriz_curricular: extractFirst(r, 'NomeMatrizCurricular') || null,
            tipo_contrato_id:       parseInt(extractFirst(r, 'TipoContratoID')) || null,
            synced_at:              new Date().toISOString(),
        }))
        .filter(r => r.contrato_id > 0);

    console.log(`  ${rows.length} matrículas encontradas. Upserting...`);

    await pgUpsert(PFX + 'sponte_matriculas', rows, 'contrato_id');
    const synced = rows.length;
    console.log(`\n  ✓ ${synced} matrículas sincronizadas`);
    return synced;
}

function parseParcelas(xml) {
    return extractAll(xml, 'wsParcela')
        .filter(r => extractFirst(r, 'ContaReceberID') !== '0')
        .map(r => ({
            conta_receber_id: parseInt(extractFirst(r, 'ContaReceberID')) || 0,
            numero_parcela:   extractFirst(r, 'NumeroParcela') || '0',
            aluno_id:         parseInt(extractFirst(r, 'AlunoID')) || null,
            situacao_parcela: extractFirst(r, 'SituacaoParcela') || null,
            data_pagamento:   parseBrDate(extractFirst(r, 'DataPagamento')),
            vencimento:       parseBrDate(extractFirst(r, 'Vencimento')),
            valor_parcela:    parseBrNumber(extractFirst(r, 'ValorParcela')),
            valor_pago:       parseBrNumber(extractFirst(r, 'ValorPago')),
            forma_cobranca:   extractFirst(r, 'FormaCobranca') || null,
            categoria:        extractFirst(r, 'Categoria') || null,
            categoria_id:     parseInt(extractFirst(r, 'CategoriaID')) || null,
            sacado:           extractFirst(r, 'Sacado') || null,
            bolsa_associada:  extractFirst(r, 'BolsaAssociada') || null,
            conta_creditar:   extractFirst(r, 'ContaCreditar') || null,
            synced_at:        new Date().toISOString(),
        }))
        .filter(r => r.conta_receber_id > 0);
}

// ─── Sync parcelas ────────────────────────────────────────────────────────────

async function syncParcelas() {
    console.log(`  Buscando parcelas ${startDate} → ${endDate}...`);

    const chunks = [];
    const cursor = new Date(startDate + 'T12:00:00');
    const last   = new Date(endDate   + 'T12:00:00');
    while (cursor <= last) {
        const cs = cursor.toISOString().split('T')[0];
        cursor.setMonth(cursor.getMonth() + 6);
        cursor.setDate(0);
        const ce = cursor < last ? cursor.toISOString().split('T')[0] : endDate;
        chunks.push({ start: cs, end: ce });
        cursor.setDate(cursor.getDate() + 1);
    }

    let totalSynced = 0;

    for (const chunk of chunks) {
        const xml = await soapCall('GetParcelas',
            `<sParametrosBusca>DataPagamento=${chunk.start.replace(/-/g,'/')} e ${chunk.end.replace(/-/g,'/')}</sParametrosBusca>`
        ).catch(e => { console.error(`  chunk ${chunk.start}→${chunk.end}: ${e.message}`); return ''; });
        if (!xml) continue;

        const rows = parseParcelas(xml);

        await pgUpsert(PFX + 'sponte_parcelas', rows, 'conta_receber_id,numero_parcela');
        totalSynced += rows.length;
        process.stdout.write(`\r  ${totalSynced} parcelas processadas...`);
    }
    console.log(`\n  ✓ ${totalSynced} parcelas sincronizadas`);

    // Não recalcula financial_goals.monthly_achieved aqui: o cron horário só busca os últimos 3 dias,
    // e somar só essas parcelas sobrescrevia o total do mês (setembro ficou em 1.669 em vez de 13.483).
    // O atingido é calculado ao vivo de sponte_parcelas no frontend (GoalGauge.tsx).
    return totalSynced;
}


// Inadimplência: o sync acima busca por data de pagamento (só traz parcela paga). Aqui a busca é por
// vencimento, que traz também Pendente e Cancelada; do início do ano até 45 dias à frente.
async function syncAbertas() {
    const fim = new Date(now.getTime() + 45 * 86400000).toISOString().split('T')[0];
    const ini = process.env.ABERTAS_DESDE || `${year}-01-01`;
    console.log(`  Buscando parcelas por vencimento ${ini} → ${fim}...`);
    const cursor = new Date(ini + 'T12:00:00');
    const last   = new Date(fim + 'T12:00:00');
    let total = 0, falhas = 0;
    const inicioRodada = new Date().toISOString();
    while (cursor <= last) {
        const cs = cursor.toISOString().split('T')[0];
        cursor.setMonth(cursor.getMonth() + 1);
        cursor.setDate(0);
        const ce = cursor < last ? cursor.toISOString().split('T')[0] : fim;
        const xml = await soapCall('GetParcelas',
            `<sParametrosBusca>DataVencimento=${cs.replace(/-/g,'/')} e ${ce.replace(/-/g,'/')}</sParametrosBusca>`
        ).catch(e => { console.error(`  vencimento ${cs}→${ce}: ${e.message}`); falhas++; return ''; });
        cursor.setDate(cursor.getDate() + 1);
        if (!xml) { falhas++; continue; }
        const rows = parseParcelas(xml);
        await pgUpsert(PFX + 'sponte_parcelas', rows, 'conta_receber_id,numero_parcela');
        total += rows.length;
        process.stdout.write(`\r  ${total} parcelas por vencimento...`);
    }
    console.log(`\n  ✓ ${total} parcelas por vencimento sincronizadas`);

    // Plano refeito no Sponte (ex.: antecipação) apaga/substitui a conta antiga: a linha velha ficava Pendente
    // para sempre no espelho e disparava cobrança a quem estava em dia. Pendente do período que a busca desta
    // rodada não devolveu mais não existe no Sponte: vira Cancelada. Só com a rodada inteira sem falha.
    if (falhas === 0 && total > 0) {
        const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${PFX}sponte_parcelas?situacao_parcela=eq.Pendente&vencimento=gte.${ini}&vencimento=lte.${fim}&synced_at=lt.${inicioRodada}`, {
            method: 'PATCH',
            headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
            body: JSON.stringify({ situacao_parcela: 'Cancelada' }),
        });
        const baixadas = r.ok ? (await r.json()).length : -1;
        console.log(baixadas >= 0 ? `  ✓ ${baixadas} parcelas pendentes que sumiram do Sponte marcadas como canceladas` : `  ! limpeza de pendentes velhas falhou: HTTP ${r.status}`);
    } else if (falhas) console.log(`  ! ${falhas} janelas falharam: limpeza de pendentes velhas não rodou`);
}

// INPC (série 188 do Banco Central) para atualizar parcelas em atraso no dashboard de inadimplência
async function syncInpc() {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.188/dados?formato=json&dataInicial=01/01/${year - 1}`);
    if (!r.ok) { console.error(`  INPC: HTTP ${r.status}`); return; }
    const rows = (await r.json()).map(x => ({ mes: x.data.split('/').reverse().join('-'), variacao: parseFloat(x.valor) })).filter(x => !Number.isNaN(x.variacao));
    await pgUpsert('indice_inpc', rows, 'mes');
    console.log(`  ✓ ${rows.length} meses de INPC`);
}


// ─── Contatos do aluno (GetAlunos por AlunoID) ────────────────────────────────
// GetMatriculas não traz celular. Lê o cadastro dos alunos com matrícula Vigente/Pré ou parcela pendente
// que ainda não têm contato carregado (ou carregado há mais de 7 dias), até `limite` por execução.
async function syncContatos(limite = 600) {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
    const get = async (q) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: H })).json();
    const ids = new Set();
    for (let off = 0; ; off += 1000) {
        const r = await get(`sponte_matriculas?select=aluno_id&situacao_id=in.(1,6)&limit=1000&offset=${off}&order=id`);
        r.forEach(x => x.aluno_id && ids.add(x.aluno_id)); if (r.length < 1000) break;
    }
    for (let off = 0; ; off += 1000) {
        const r = await get(`sponte_parcelas?select=aluno_id&situacao_parcela=eq.Pendente&limit=1000&offset=${off}&order=id`);
        r.forEach(x => x.aluno_id && ids.add(x.aluno_id)); if (r.length < 1000) break;
    }
    const velho = Date.now() - 7 * 864e5;
    const feitos = new Map();
    for (let off = 0; ; off += 1000) {
        const r = await get(`sponte_alunos_contato?select=aluno_id,synced_at&limit=1000&offset=${off}&order=aluno_id`);
        r.forEach(x => feitos.set(x.aluno_id, Date.parse(x.synced_at))); if (r.length < 1000) break;
    }
    const fila = [...ids].filter(i => !feitos.has(i)).concat([...ids].filter(i => feitos.has(i) && feitos.get(i) < velho)).slice(0, limite);
    console.log(`  ${ids.size} alunos relevantes, ${fila.length} a ler agora`);
    let rows = [];
    for (const id of fila) {
        try {
            const xml = await soapCall('GetAlunos', `<sParametrosBusca>AlunoID=${id}</sParametrosBusca>`);
            if (!xml.includes('<wsAluno>')) continue;
            rows.push({ aluno_id: id, celular: extractFirst(xml, 'Celular') || null, telefone: extractFirst(xml, 'Telefone') || null,
                        email: extractFirst(xml, 'Email') || null, synced_at: new Date().toISOString() });
        } catch (e) { console.error(`  aluno ${id}: ${e.message}`); }
        if (rows.length >= 100) { await pgUpsert('sponte_alunos_contato', rows, 'aluno_id'); rows = []; }
    }
    await pgUpsert('sponte_alunos_contato', rows, 'aluno_id');
    const n = await pgRpc('sponte_contatos_aplicar');
    console.log(`  ✓ contatos lidos; ${n} matrículas ganharam celular`);
}


// ─── Prontuário (Acadêmico): cadastro completo e histórico de notas ──────────────
// GetAlunos devolve SenhaPortal/LoginPortal: nunca gravar nem imprimir. Só a Faculdade (a Escola entra depois).
const campoCru = (xml, t) => { const v = (extractFirst(xml, t) || '').trim(); return v === '' ? null : v; };
const campo = campoCru;
const dataBr = (s) => { const d = parseBrDate(s); return d || null; };

async function syncAlunos(limite = 800) {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
    const get = async (q) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: H })).json();
    const ids = new Set();
    for (let off = 0; ; off += 1000) {
        const r = await get(`sponte_matriculas?select=aluno_id&limit=1000&offset=${off}&order=id`);
        r.forEach(x => x.aluno_id && ids.add(x.aluno_id)); if (r.length < 1000) break;
    }
    const feitos = new Map();
    for (let off = 0; ; off += 1000) {
        const r = await get(`ac_alunos?select=aluno_id,synced_at&limit=1000&offset=${off}&order=aluno_id`);
        r.forEach(x => feitos.set(x.aluno_id, Date.parse(x.synced_at))); if (r.length < 1000) break;
    }
    const velho = Date.now() - 14 * 864e5;
    const fila = [...ids].filter(i => !feitos.has(i)).concat([...ids].filter(i => feitos.has(i) && feitos.get(i) < velho)).slice(0, limite);
    console.log(`  ${ids.size} alunos com matrícula, ${fila.length} a ler agora`);
    let rows = [], n = 0;
    for (const id of fila) {
        try {
            const xml = await soapCall('GetAlunos', `<sParametrosBusca>AlunoID=${id}</sParametrosBusca>`);
            if (!xml.includes('<wsAluno>')) continue;
            const a = xml.replace(/<ws(Responsavel|Responsaveis)[A-Za-z]*>[\s\S]*?<\/ws[A-Za-z]+>/g, '');
            rows.push({
                aluno_id: id, nome: campo(a, 'Nome'), cpf: campo(a, 'CPF'), rg: campo(a, 'RG'), data_nascimento: dataBr(campo(a, 'DataNascimento')),
                sexo: campo(a, 'Sexo'), email: campo(a, 'Email'), telefone: campo(a, 'Telefone'), celular: campo(a, 'Celular'),
                cep: campo(a, 'CEP'), endereco: campo(a, 'Endereco'), numero_endereco: campo(a, 'NumeroEndereco'), bairro: campo(a, 'Bairro'),
                cidade: campo(a, 'Cidade'), cidade_natal: campo(a, 'CidadeNatal'), ra: campo(a, 'RA'), situacao: campo(a, 'Situacao'),
                origem: campo(a, 'Origem'), observacao: campo(a, 'Observacao'), data_cadastro: dataBr(campo(a, 'DataCadastro')),
                inadimplente_sponte: /^sim$/i.test(campo(a, 'Inadimplente') ?? ''),
                responsavel_financeiro_id: Number(campo(a, 'ResponsavelFinanceiroID')) || null,
                responsavel_didatico_id: Number(campo(a, 'ResponsavelDidaticoID')) || null,
                synced_at: new Date().toISOString(),
            });
        } catch (e) { console.error(`  aluno ${id}: ${e.message}`); }
        if (rows.length >= 100) { n += rows.length; await pgUpsert('ac_alunos', rows, 'aluno_id'); rows = []; }
    }
    n += rows.length; await pgUpsert('ac_alunos', rows, 'aluno_id');
    console.log(`  ✓ ${n} cadastros gravados`);
}


// Professores: GetFuncionarios (só Professor=Sim). Casa com ac_professores pelo nome (igual, ou primeiro+último nome únicos); sem par, cria.
// Campo que a equipe editou (ac_professores.campos_editados) nunca é sobrescrito. Dados pessoais/bancários vão para ac_professor_privado.
// A API NÃO traz foto, titulação, tipo de pagamento, PIS/PASEP nem dados bancários: esses ficam por conta da equipe. DRY=1 só mostra.
async function syncProfessores() {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
    const base = `${process.env.SUPABASE_URL}/rest/v1`;
    const get = async (q) => (await fetch(`${base}/${q}`, { headers: H })).json();
    const dry = process.env.DRY === '1';
    const sa = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const func = new Map();
    for (const q of ['Cargo=Professor', 'Nome=a', 'Nome=e', 'Nome=i', 'Nome=o', 'Nome=u']) {
        const xml = await soapCall('GetFuncionarios', `<sParametrosBusca>${q}</sParametrosBusca>`);
        for (const b of extractAll(xml, 'wsFuncionario')) { const id = Number(campo(b, 'FuncionarioID')); if (id) func.set(id, b); }
    }
    const profs = [...func.entries()].filter(([, b]) => /^(sim|true|1)$/i.test(campo(b, 'Professor') ?? '') || /professor/i.test(campo(b, 'Cargo') ?? '')).filter(([, b]) => !/\bteste/i.test(campo(b, 'Nome') ?? ''));
    console.log(`  ${func.size} funcionários lidos, ${profs.length} professores`);
    const atuais = await get('ac_professores?select=id,nome,sponte_funcionario_id,campos_editados&limit=5000');
    const priv = new Map((await get('ac_professor_privado?select=professor_id&limit=5000')).map(x => [x.professor_id, true]));
    const porNome = new Map(); atuais.forEach(a => { const k = sa(a.nome); porNome.set(k, [...(porNome.get(k) ?? []), a]); });
    // nome do AVA/Moodle costuma ser abreviado ("Elton Roney" × "Elton Roney Da Silva Carvalho"): vale se TODAS as palavras (2 ou mais) estão no nome do Sponte
    const toks = (n) => sa(n).split(' ').filter(t => !['de', 'da', 'do', 'dos', 'das', 'e'].includes(t));
    const contido = (curto, longo) => { const c = toks(curto), l = new Set(toks(longo)); return c.length >= 2 && c.every(t => l.has(t)); };
    let novos = 0, ligados = 0, ambiguos = 0;
    for (const [fid, b] of profs) {
        const nome = campo(b, 'Nome') || campo(b, 'NomeCompleto'); const completo = campo(b, 'NomeCompleto') || nome;
        let a = atuais.find(x => x.sponte_funcionario_id === fid);
        if (!a) {
            const livres = (l) => (l ?? []).filter(x => !x.sponte_funcionario_id);
            for (const n of [nome, completo]) { const l = livres(porNome.get(sa(n))); if (l.length === 1) { a = l[0]; break; } }
            if (!a) { const l = livres(atuais).filter(x => contido(x.nome, completo)); if (l.length === 1) a = l[0]; else if (l.length > 1) ambiguos++; }
        }
        const ed = new Set(a?.campos_editados ?? []);
        const dados = {
            sponte_funcionario_id: fid, nome_completo: completo, cargo: campo(b, 'Cargo'), email: campo(b, 'Email') || undefined, celular: campo(b, 'Celular'), telefone: campo(b, 'Telefone'),
            situacao_sponte: campo(b, 'Situacao'), data_admissao: dataBr(campo(b, 'DataAdmissao')), obs: campo(b, 'Observacao') || undefined,
            ativo: !/inativ/i.test(campo(b, 'Situacao') ?? ''), sincronizado_em: new Date().toISOString(),
        };
        const priv_ = { cpf: campo(b, 'CPF'), rg: campo(b, 'RG'), nascimento: dataBr(campo(b, 'DataNascimento')), sexo: campo(b, 'Sexo'), estado_civil: campo(b, 'EstadoCivil'), cidade_natal: campo(b, 'CidadeNatal'),
            cep: campo(b, 'CEP'), endereco: campo(b, 'Endereco'), numero: campo(b, 'NumeroEndereco'), complemento: campo(b, 'ComplementoEndereco'), bairro: campo(b, 'Bairro'), cidade: campo(b, 'Cidade'), carteira_profissional: campo(b, 'CarteiraProfissional') };
        for (const k of Object.keys(dados)) if (dados[k] === undefined || ed.has(k)) delete dados[k];
        for (const k of Object.keys(priv_)) if (ed.has(k)) delete priv_[k];
        for (const k of Object.keys(priv_)) if (priv_[k] === '') priv_[k] = null;
        if (a) { ligados++; a.sponte_funcionario_id = fid; } else novos++;
        if (dry) continue;
        let id = a?.id;
        if (a) { const r = await fetch(`${base}/ac_professores?id=eq.${a.id}`, { method: 'PATCH', headers: H, body: JSON.stringify(dados) }); if (!r.ok) throw new Error(`prof ${nome}: ${(await r.text()).slice(0, 200)}`); }
        else { const r = await fetch(`${base}/ac_professores`, { method: 'POST', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ nome, ...dados }) }); if (!r.ok) throw new Error(`prof ${nome}: ${(await r.text()).slice(0, 200)}`); id = (await r.json())[0].id; }
        const r2 = await fetch(`${base}/ac_professor_privado${priv.has(id) ? `?professor_id=eq.${id}` : ''}`, { method: priv.has(id) ? 'PATCH' : 'POST', headers: H, body: JSON.stringify(priv.has(id) ? { ...priv_, atualizado_em: new Date().toISOString() } : { professor_id: id, ...priv_ }) });
        if (!r2.ok) throw new Error(`priv ${nome}: ${(await r2.text()).slice(0, 200)}`);
    }
    console.log(`  ✓ ${ligados} já existiam (ligados ao Sponte), ${novos} novos, ${ambiguos} nomes ambíguos${dry ? ' (DRY: nada gravado)' : ''}`);
}

// Cursos: GetCursos (sigla, nº de módulos, modular), GetMatrizCurricular (disciplinas por módulo com C.H.) e GetPlanosCursos (planos
// financeiros) para cada ac_programas ligado ao Sponte. Só PREENCHE o que está vazio (campo nulo; matriz e planos só se o curso ainda
// não tem nenhum), então o que a equipe editou no Acadêmico nunca é sobrescrito. DRY=1 só mostra o que faria.
async function syncCursos() {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
    const base = `${process.env.SUPABASE_URL}/rest/v1`;
    const get = async (q) => (await fetch(`${base}/${q}`, { headers: H })).json();
    const send = async (method, q, body) => { const r = await fetch(`${base}/${q}`, { method, headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${method} ${q}: ${r.status} ${(await r.text()).slice(0, 200)}`); };
    const dry = process.env.DRY === '1';
    const progs = await get('ac_programas?select=id,nome,sponte_curso_id,sigla,n_modulos&sponte_curso_id=not.is.null&order=id');
    const comDisc = new Set((await get('ac_programa_disciplinas?select=programa_id&limit=100000')).map(x => x.programa_id));
    const comPlano = new Set((await get('ac_programa_planos?select=programa_id&limit=100000')).map(x => x.programa_id));
    const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
    const dt = (v) => { if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v ?? '')) return null; const d = dataBr(v); return d && d > '1901-01-01' ? d : null; };
    const parte = (b, k, conta, bolsa) => ({ n_parcelas: num(campo(b, `NumeroParcelas${k}`)) || null, valor: num(campo(b, `ValorParcela${k}`)) || null, data_inicial: dt(campo(b, `DataInicial${k}`)), forma: '', categoria: (conta && campo(b, conta)) || '', bolsa: (bolsa && campo(b, bolsa)) || '', abatimento: null });
    let nCur = 0, nDisc = 0, nPlano = 0;
    for (const p of progs) {
        try {
            const cx = await soapCall('GetCursos', `<sParametrosBusca>CursoID=${p.sponte_curso_id}</sParametrosBusca>`);
            if (cx.includes('<wsCurso>')) {
                const c = cx.replace(/<wsDisciplinas>[\s\S]*?<\/wsDisciplinas>/g, '');
                const patch = {};
                if (!p.sigla && campo(c, 'Sigla')) patch.sigla = campo(c, 'Sigla');
                if (p.n_modulos == null && Number(campo(c, 'NumeroModulos'))) { patch.n_modulos = Number(campo(c, 'NumeroModulos')); patch.modular = /^sim$/i.test(campo(c, 'Modular') ?? ''); }
                if (Object.keys(patch).length) { nCur++; if (!dry) await send('PATCH', `ac_programas?id=eq.${p.id}`, patch); }
            }
            if (!comDisc.has(p.id)) {
                const mx = await soapCall('GetMatrizCurricular', `<sParametrosBusca>CursoID=${p.sponte_curso_id}</sParametrosBusca>`);
                const mat = mx.match(/<wsMatrizCurricular>[\s\S]*?<\/wsMatrizCurricular>/)?.[0] ?? '';
                const linhas = extractAll(mat, 'Disciplinas').map((d, i) => ({ programa_id: p.id, modulo: Number(campo(d, 'Modulo')) || 1, nome: campo(d, 'Nome') ?? '', carga_horaria: Number(campo(d, 'CH')) || null, optativa: /optativ/i.test(campo(d, 'Nome') ?? ''), ordem: i })).filter(l => l.nome);
                if (linhas.length) { nDisc += linhas.length; if (!dry) await send('POST', 'ac_programa_disciplinas', linhas); }
            }
            if (!comPlano.has(p.id)) {
                const px = await soapCall('GetPlanosCursos', `<nCursoID>${p.sponte_curso_id}</nCursoID><sParametrosBusca></sParametrosBusca>`);
                const planos = extractAll(px, 'PlanoCurso').map(b => ({
                    programa_id: p.id, modulo: 1, descricao: campo(b, 'DescricaoPlano') ?? 'Plano', ativo: campo(b, 'Situacao') === '0', padrao: campo(b, 'Padrao') === '1',
                    dados: { mensalidade: parte(b, 'Mensalidade', 'DescricaoPlanoContaMensalidade', 'DescricaoBolsaMensalidade'), material: parte(b, 'Material', 'DescricaoPlanoMaterial'), matricula: parte(b, 'Matricula', 'DescricaoPlanoMatricula'), outros: parte(b, 'Outros', 'DescricaoPlanoOutros') },
                    matricula_web: {},
                }));
                if (planos.length) { nPlano += planos.length; if (!dry) await send('POST', 'ac_programa_planos', planos); }
                if (dry && planos[0]) console.log('  exemplo', p.nome, JSON.stringify(planos[0]).slice(0, 400), 'Situacao bruta:', extractAll(px, 'PlanoCurso').slice(0, 3).map(b => campo(b, 'Situacao') + '/' + campo(b, 'Padrao')).join(' '));
            }
        } catch (e) { console.error(`  curso ${p.id}: ${e.message}`); }
    }
    console.log(`  ${dry ? '(simulação) ' : ''}${progs.length} cadastros lidos: ${nCur} com dados do curso, ${nDisc} disciplinas da matriz, ${nPlano} planos`);
}

// Histórico: GetBoletim por aluno × turma (uma chamada devolve todas as disciplinas da turma). Turma já lida e encerrada não volta;
// turma de matrícula Vigente/Pré é relida a cada 3 dias (a nota muda).
async function syncHistorico(limite = 400) {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
    const get = async (q) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: H })).json();
    const pares = new Map();
    for (let off = 0; ; off += 1000) {
        const r = await get(`sponte_matriculas?select=aluno_id,turma_id,nome_turma,situacao_id&turma_id=not.is.null&limit=1000&offset=${off}&order=id`);
        r.forEach(x => { if (x.aluno_id) { const k = `${x.aluno_id}:${x.turma_id}`; const p = pares.get(k); pares.set(k, { ...x, ativo: (p?.ativo) || [1, 6].includes(x.situacao_id) }); } });
        if (r.length < 1000) break;
    }
    const lidos = new Map();
    for (let off = 0; ; off += 1000) {
        const r = await get(`ac_historico_lido?select=aluno_id,turma_id,lido_em&limit=1000&offset=${off}&order=aluno_id,turma_id`);
        r.forEach(x => lidos.set(`${x.aluno_id}:${x.turma_id}`, Date.parse(x.lido_em))); if (r.length < 1000) break;
    }
    const venceu = Date.now() - 3 * 864e5;
    const todos = [...pares.entries()].map(([k, v]) => ({ k, ...v }));
    const fila = todos.filter(p => !lidos.has(p.k)).concat(todos.filter(p => lidos.has(p.k) && p.ativo && lidos.get(p.k) < venceu)).slice(0, limite);
    console.log(`  ${todos.length} aluno×turma, ${fila.length} a ler agora`);
    let rows = [], marc = [], n = 0;
    const grava = async () => { n += rows.length; await pgUpsert('ac_historico', rows, 'aluno_id,turma_id,disciplina_id'); await pgUpsert('ac_historico_lido', marc, 'aluno_id,turma_id'); rows = []; marc = []; };
    for (const p of fila) {
        try {
            const xml = await soapCall('GetBoletim', `<nAlunoID>${p.aluno_id}</nAlunoID><nTurmaID>${p.turma_id}</nTurmaID><nDisciplinaID>0</nDisciplinaID><nModulo>0</nModulo>`);
            for (const b of extractAll(xml, 'NotasBoletim')) {
                const did = Number(campo(b, 'DisciplinaID')); if (!did) continue;
                rows.push({ aluno_id: p.aluno_id, turma_id: p.turma_id, disciplina_id: did, nome_turma: p.nome_turma, disciplina: campo(b, 'Disciplina'),
                    modulo: Number(campo(b, 'Modulo')) || null, nota1: campo(b, 'Nota1'), nota2: campo(b, 'Nota2'), nota3: campo(b, 'Nota3'), nota4: campo(b, 'Nota4'),
                    media: campo(b, 'MediaFinal') ?? campo(b, 'Media'), exame_final: /^sim$/i.test(campo(b, 'TemExame') ?? '') ? campo(b, 'ExameFinal') : null,
                    faltas: campo(b, 'TotalFaltas'), situacao: campo(b, 'SituacaoDidatica'), synced_at: new Date().toISOString() });
            }
            marc.push({ aluno_id: p.aluno_id, turma_id: p.turma_id, lido_em: new Date().toISOString() });
        } catch (e) { console.error(`  ${p.k}: ${e.message}`); }
        if (marc.length >= 100) await grava();
    }
    await grava();
    console.log(`  ✓ ${n} linhas de disciplina gravadas`);
}


// ─── Moodle no prontuário: acessos, progresso e nota final por curso ─────────────
// Lê MOODLE_URL/MOODLE_TOKEN do cofre da produção (MOODLE_VAULT_URL/MOODLE_VAULT_KEY) ou do ambiente. Só leitura.
async function syncMoodle(limite = 500) {
    const vUrl = process.env.MOODLE_VAULT_URL || process.env.SUPABASE_URL, vKey = process.env.MOODLE_VAULT_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    const sec = async (k) => (await (await fetch(`${vUrl}/rest/v1/rpc/integ_get_secret`, { method: 'POST', headers: { apikey: vKey, Authorization: `Bearer ${vKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: k }) })).json());
    const base = String(await sec('MOODLE_URL')).replace(/\/+$/, ''), tok = await sec('MOODLE_TOKEN');
    if (!base || !tok) throw new Error('MOODLE_URL/MOODLE_TOKEN não encontrados');
    const call = async (fn, p = {}) => { const b = new URLSearchParams({ wstoken: tok, wsfunction: fn, moodlewsrestformat: 'json' }); for (const [k, v] of Object.entries(p)) b.append(k, v); return (await fetch(`${base}/webservice/rest/server.php`, { method: 'POST', body: b, signal: AbortSignal.timeout(30000) })).json(); };
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
    const get = async (q) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: H })).json();
    const todos = [];
    for (let off = 0; ; off += 1000) {
        const r = await get(`ac_alunos?select=aluno_id,email&email=not.is.null&limit=1000&offset=${off}&order=aluno_id`);
        todos.push(...r); if (r.length < 1000) break;
    }
    const feitos = new Map();
    for (let off = 0; ; off += 1000) {
        const r = await get(`ac_moodle_usuarios?select=aluno_id,sincronizado_em&limit=1000&offset=${off}&order=aluno_id`);
        r.forEach(x => feitos.set(x.aluno_id, Date.parse(x.sincronizado_em))); if (r.length < 1000) break;
    }
    const velho = process.env.MOODLE_RELER_TUDO ? Date.now() + 864e5 : Date.now() - 3 * 864e5;
    const fila = todos.filter(a => !feitos.has(a.aluno_id)).concat(todos.filter(a => feitos.has(a.aluno_id) && feitos.get(a.aluno_id) < velho)).slice(0, limite);
    console.log(`  ${todos.length} alunos com e-mail, ${fila.length} a ler agora`);
    const ts = (v) => (v ? new Date(v * 1000).toISOString() : null);
    let us = [], cs = [], n = 0;
    const infoCurso = new Map();
    const grava = async () => { n += us.length; await pgUpsert('ac_moodle_usuarios', us, 'aluno_id'); await pgUpsert('ac_moodle_cursos', cs, 'aluno_id,curso_id'); us = []; cs = []; };
    for (const a of fila) {
        try {
            const u = (await call('core_user_get_users_by_field', { field: 'email', 'values[0]': a.email.trim() }))?.[0];
            const agora = new Date().toISOString();
            if (!u?.id) { us.push({ aluno_id: a.aluno_id, moodle_user_id: null, usuario: null, primeiro_acesso: null, ultimo_acesso: null, suspenso: null, encontrado: false, sincronizado_em: agora }); }
            else {
                const [cursos, notas] = await Promise.all([call('core_enrol_get_users_courses', { userid: u.id }), call('gradereport_overview_get_course_grades', { userid: u.id })]);
                const nota = new Map((notas?.grades ?? []).map(g => [g.courseid, g.grade]));
                us.push({ aluno_id: a.aluno_id, moodle_user_id: u.id, usuario: u.username ?? null, primeiro_acesso: ts(u.firstaccess), ultimo_acesso: ts(u.lastaccess), suspenso: !!u.suspended, encontrado: true, sincronizado_em: agora });
                // Curso que já saiu das inscrições (ex.: P1 de 2025.2) some de core_enrol_get_users_courses, mas a nota segue no relatório: buscar o curso pelo id
                const vistos = new Set((Array.isArray(cursos) ? cursos : []).map(c => c.id));
                const faltam = (notas?.grades ?? []).filter(g => !vistos.has(g.courseid) && g.grade && g.grade !== '-').map(g => g.courseid);
                const extras = [];
                if (faltam.length) {
                    const novos = faltam.filter(id => !infoCurso.has(id));
                    if (novos.length) {
                        const r = await call('core_course_get_courses', Object.fromEntries(novos.map((id, i) => [`options[ids][${i}]`, id])));
                        for (const c of Array.isArray(r) ? r : []) infoCurso.set(c.id, c);
                    }
                    for (const id of faltam) { const c = infoCurso.get(id); if (c) extras.push({ id, fullname: c.fullname, startdate: c.startdate, enddate: c.enddate, progress: null, completed: false, lastaccess: null }); }
                }
                for (const c of [...(Array.isArray(cursos) ? cursos : []), ...extras]) cs.push({ aluno_id: a.aluno_id, curso_id: c.id, nome: c.fullname, inicio: ts(c.startdate), fim: ts(c.enddate), progresso: c.progress ?? null, concluido: !!c.completed, ultimo_acesso: ts(c.lastaccess), nota_final: (nota.get(c.id) && nota.get(c.id) !== '-') ? nota.get(c.id) : null, sincronizado_em: agora });
            }
        } catch (e) { console.error(`  aluno ${a.aluno_id}: ${e.message}`); }
        if (us.length >= 50) await grava();
    }
    await grava();
    console.log(`  ✓ ${n} alunos lidos no Moodle`);
}


// ─── Fotos dos alunos: app do Sponte (a mesma do Portal) e, na falta, a do Moodle ───
const FOTO_MAX = 600_000; // caracteres do base64
const dataUrl = (buf) => { const b64 = Buffer.from(buf).toString('base64'); const mime = b64.startsWith('/9j/') ? 'image/jpeg' : b64.startsWith('iVBOR') ? 'image/png' : null; return mime && b64.length >= 100 && b64.length <= FOTO_MAX ? `data:${mime};base64,${b64}` : null; };
async function syncFotos(limite = 1500) {
    const vUrl = process.env.MOODLE_VAULT_URL || process.env.SUPABASE_URL, vKey = process.env.MOODLE_VAULT_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    const sec = async (k) => (await (await fetch(`${vUrl}/rest/v1/rpc/integ_get_secret`, { method: 'POST', headers: { apikey: vKey, Authorization: `Bearer ${vKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: k }) })).json());
    const base = String(await sec('MOODLE_URL')).replace(/\/+$/, ''), tok = await sec('MOODLE_TOKEN');
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
    const get = async (q) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: H })).json();
    const todos = [];
    for (let off = 0; ; off += 1000) { const r = await get(`ac_alunos?select=aluno_id&limit=1000&offset=${off}&order=aluno_id`); todos.push(...r.map(x => x.aluno_id)); if (r.length < 1000) break; }
    const feitos = new Map();
    for (let off = 0; ; off += 1000) { const r = await get(`ac_alunos_foto?select=aluno_id,lida_em,origem&limit=1000&offset=${off}&order=aluno_id`); r.forEach(x => { feitos.set(x.aluno_id, (x.origem === 'secretaria' || x.origem === 'portal') ? Infinity : Date.parse(x.lida_em)); }); if (r.length < 1000) break; }
    const mu = new Map();
    for (let off = 0; ; off += 1000) { const r = await get(`ac_moodle_usuarios?select=aluno_id,moodle_user_id&moodle_user_id=not.is.null&limit=1000&offset=${off}&order=aluno_id`); r.forEach(x => mu.set(x.aluno_id, x.moodle_user_id)); if (r.length < 1000) break; }
    const velho = Date.now() - 30 * 864e5;
    const fila = todos.filter(id => !feitos.has(id)).concat(todos.filter(id => feitos.has(id) && feitos.get(id) < velho)).slice(0, limite);
    console.log(`  ${todos.length} alunos, ${fila.length} a ler agora`);
    const res = new Map(); let i = 0;
    const worker = async () => { while (i < fila.length) { const id = fila[i++]; try {
        const x = await soapCall('GetImageApp', `<nAlunoID>${id}</nAlunoID><nResponsavelID>0</nResponsavelID>`);
        const b64 = ((x.match(/<Foto>([^<]*)<\/Foto>/) ?? [])[1] ?? '').replace(/\s+/g, '');
        const f = b64.length >= 100 && /^[A-Za-z0-9+/]+={0,2}$/.test(b64) ? dataUrl(Buffer.from(b64, 'base64')) : null;
        res.set(id, f ? { foto: f, origem: 'sponte' } : { foto: null, origem: null });
    } catch (e) { console.error(`  sponte ${id}: ${e.message}`); } } };
    await Promise.all(Array.from({ length: 5 }, worker));
    // Moodle para quem não tem no Sponte (foto própria = pluginfile; a padrão vem de theme/image.php)
    const faltam = fila.filter(id => res.has(id) && !res.get(id).foto && mu.has(id));
    let moo = 0;
    for (let k = 0; k < faltam.length; k += 100) {
        const lote = faltam.slice(k, k + 100);
        const b = new URLSearchParams({ wstoken: tok, wsfunction: 'core_user_get_users_by_field', moodlewsrestformat: 'json', field: 'id' });
        lote.forEach((id, j) => b.append(`values[${j}]`, mu.get(id)));
        let us = []; try { us = await (await fetch(`${base}/webservice/rest/server.php`, { method: 'POST', body: b, signal: AbortSignal.timeout(60000) })).json(); } catch (e) { console.error(`  moodle lote: ${e.message}`); continue; }
        const porUser = new Map((Array.isArray(us) ? us : []).map(u => [u.id, u]));
        for (const id of lote) {
            const url = porUser.get(mu.get(id))?.profileimageurl;
            if (!url || !/pluginfile\.php/.test(url)) continue;
            try {
                const r = await fetch(url.replace(/\/f2(\?|$)/, '/f1$1'), { signal: AbortSignal.timeout(30000) });
                if (!r.ok) continue;
                const f = dataUrl(await r.arrayBuffer());
                if (f) { res.set(id, { foto: f, origem: 'moodle' }); moo++; }
            } catch (e) { console.error(`  moodle foto ${id}: ${e.message}`); }
        }
    }
    const agora = new Date().toISOString();
    const linhas = [...res].map(([aluno_id, v]) => ({ aluno_id, foto: v.foto, origem: v.origem, lida_em: agora }));
    for (let k = 0; k < linhas.length; k += 50) await pgUpsert('ac_alunos_foto', linhas.slice(k, k + 50), 'aluno_id');
    console.log(`  ✓ ${linhas.length} lidos: ${linhas.filter(l => l.origem === 'sponte').length} com foto do Sponte/Portal, ${moo} do Moodle`);
}

// ─── Contas a pagar (GetParcelasPagar) ────────────────────────────────────────
// Traz o Contas a Pagar do Sponte para fin_pagar / fin_pagar_parcelas (uma conta = ContaPagarID). Idempotente.
// PAGAR_DESDE (padrão 2025-01-01) define o começo; vai até o fim do próximo ano. Sponte é a fonte enquanto o lançamento for feito lá.
async function syncPagar() {
    const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
    const base = `${process.env.SUPABASE_URL}/rest/v1`;
    const get = async (q) => { const r = await fetch(`${base}/${q}`, { headers: H }); if (!r.ok) throw new Error(`GET ${q}: ${r.status}`); return r.json(); };
    const post = async (q, rows, prefer) => { const r = await fetch(`${base}/${q}`, { method: 'POST', headers: { ...H, Prefer: prefer }, body: JSON.stringify(rows) }); if (!r.ok) throw new Error(`POST ${q}: ${r.status} ${(await r.text()).slice(0, 300)}`); return r.json().catch(() => []); };
    const campo = (b, t) => { const v = campoCru(b, t); return v == null ? v : v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&'); };
    const empresa = ESCOLA ? 'escola' : 'faculdade';
    const desde = process.env.PAGAR_DESDE || '2025-01-01';
    const ate = `${year + 1}-12-31`;
    const sa = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const grupoDe = (nome) => {
        const n = sa(nome);
        if (/salari|folha|encargo|fgts|inss|13o|ferias|vale |rescis|pro.?labore|beneficio/.test(n)) return 'Pessoal e encargos';
        if (/docente|professor|pedagog|mediacao|coordenacao|tutor|banca/.test(n)) return 'Corpo docente e pedagógico';
        if (/marketing|publicidade|propaganda|comiss|anuncio/.test(n)) return 'Marketing e comercial';
        if (/sistema|licenca|software|plataforma|assinatura|hospedagem|dominio/.test(n)) return 'Tecnologia e sistemas';
        if (/tarifa|taxa|anuidade/.test(n)) return 'Tarifas e taxas (Pix, boleto, cartão)';
        if (/imposto|tribut|contribuic|iss|irpj|simples/.test(n)) return 'Tributos e impostos';
        if (/fundacao|repasse/.test(n)) return 'Repasse à Fundação';
        if (/devolu|restitu|reembolso/.test(n)) return 'Devoluções a alunos';
        return 'Administrativo e utilidades';
    };
    // meses entre desde e ate
    const janelas = [];
    for (let d = new Date(`${desde}T12:00:00`); d <= new Date(`${ate}T12:00:00`); d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) {
        const ini = new Date(d.getFullYear(), d.getMonth(), 1, 12), fim = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12);
        const f = (x) => `${x.getFullYear()}/${String(x.getMonth() + 1).padStart(2, '0')}/${String(x.getDate()).padStart(2, '0')}`;
        janelas.push([f(ini), f(fim)]);
    }
    const parcelas = new Map(); // `${conta}|${n}` -> bloco
    for (const [a, b] of janelas) {
        const xml = await soapCall('GetParcelasPagar', `<sParametrosBusca>DataVencimento=${a} e ${b}</sParametrosBusca>`);
        const ret = extractFirst(xml, 'RetornoOperacao');
        if (!/^01/.test(ret) && !/^0?3/.test(ret)) { if (!/nenhum|não encontr/i.test(ret)) console.log(`  ${a}: ${ret}`); }
        for (const blk of extractAll(xml, 'wsParcelaPagar')) {
            const conta = Number(campo(blk, 'ContaPagarID')), n = Number(campo(blk, 'NumeroParcela'));
            if (conta && n) parcelas.set(`${conta}|${n}`, blk);
        }
    }
    console.log(`  ${parcelas.size} parcelas lidas (${desde} → ${ate})`);
    const planos = new Map();
    for (const [k, blk] of parcelas) { const c = Number(k.split('|')[0]); planos.set(c, [...(planos.get(c) ?? []), blk]); }

    const cats = new Map((await get('fin_categorias?select=id,nome&tipo=eq.despesa&limit=5000')).map(c => [sa(c.nome), c.id]));
    const contas = new Map((await get(`fin_contas_bancarias?select=id,nome&empresa=eq.${empresa}&limit=500`)).map(c => [sa(c.nome), c.id]));
    const novasCats = new Map(), novasContas = new Set();
    for (const blks of planos.values()) for (const b of blks) {
        const c = campo(b, 'Categoria'); if (c && !cats.has(sa(c))) novasCats.set(sa(c), c);
        for (const t of ['ContaCreditar', 'ContaCreditada']) { const n = campo(b, t); if (n && !contas.has(sa(n))) novasContas.add(n.trim()); }
    }
    if (process.env.DRY === '1') { console.log(`  DRY: ${planos.size} contas, ${novasCats.size} categorias novas, ${novasContas.size} contas bancárias novas`); return; }
    if (novasCats.size) for (const r of await post('fin_categorias?on_conflict=nome,tipo', [...novasCats.values()].map(nome => ({ nome: nome.trim(), grupo: grupoDe(nome) })), 'resolution=merge-duplicates,return=representation')) cats.set(sa(r.nome), r.id);
    if (novasContas.size) for (const r of await post('fin_contas_bancarias?on_conflict=empresa,nome', [...novasContas].map(nome => ({ empresa, nome })), 'resolution=merge-duplicates,return=representation')) contas.set(sa(r.nome), r.id);

    const situ = (v) => /quitad|pag/i.test(v ?? '') ? 'Paga' : /cancel|renegoc/i.test(v ?? '') ? 'Cancelada' : 'Pendente';
    const linhasPlano = [];
    for (const [conta, blks] of planos) {
        blks.sort((x, y) => Number(campo(x, 'NumeroParcela')) - Number(campo(y, 'NumeroParcela')));
        const p = blks[0], venc = blks.map(b => parcelaData(campo(b, 'Vencimento'))).filter(Boolean).sort();
        linhasPlano.push({
            empresa, sponte_conta_id: conta, destino_tipo: 'fornecedor', destino_nome: (campo(p, 'Sacado') || 'Sem destino').trim(),
            data_entrada: venc[0], valor_parcela: parseBrNumber(campo(p, 'ValorParcela')), num_parcelas: Math.max(...blks.map(b => Number(campo(b, 'NumeroParcela')))),
            valor_total: blks.reduce((s, b) => s + parseBrNumber(campo(b, 'ValorParcela')), 0), primeiro_vencimento: venc[0],
            categoria_id: cats.get(sa(campo(p, 'Categoria'))) ?? null, forma_cobranca: campo(p, 'FormaCobranca') || null,
            conta_id: contas.get(sa(campo(p, 'ContaCreditar'))) ?? null, origem: 'sponte',
        });
    }
    function parcelaData(s) { return parseBrDate(s); }
    const ids = new Map();
    for (let i = 0; i < linhasPlano.length; i += 200) for (const r of await post('fin_pagar?on_conflict=empresa,sponte_conta_id', linhasPlano.slice(i, i + 200), 'resolution=merge-duplicates,return=representation')) ids.set(r.sponte_conta_id, r.id);
    const linhasParc = [];
    for (const [conta, blks] of planos) for (const b of blks) {
        const st = situ(campo(b, 'SituacaoParcela')), pago = st === 'Paga';
        linhasParc.push({
            pagar_id: ids.get(conta), numero: Number(campo(b, 'NumeroParcela')), valor: parseBrNumber(campo(b, 'ValorParcela')), vencimento: parseBrDate(campo(b, 'Vencimento')),
            forma_cobranca: (pago ? campo(b, 'TipoRecebimento') : null) || campo(b, 'FormaCobranca') || null, situacao: st,
            data_pagamento: pago ? parseBrDate(campo(b, 'DataPagamento')) : null, valor_pago: pago ? parseBrNumber(campo(b, 'ValorPago')) : null,
            conta_id: contas.get(sa(campo(b, 'ContaCreditada') || campo(b, 'ContaCreditar'))) ?? null,
            data_referencia: null, competencia: null, numero_recibo: null,
        });
    }
    for (let i = 0; i < linhasParc.length; i += 300) await post('fin_pagar_parcelas?on_conflict=pagar_id,numero', linhasParc.slice(i, i + 300), 'resolution=merge-duplicates,return=minimal');
    const pagas = linhasParc.filter(l => l.situacao === 'Paga').length;
    console.log(`  ✓ ${linhasPlano.length} contas, ${linhasParc.length} parcelas (${pagas} pagas), ${novasCats.size} categorias novas, ${novasContas.size} contas bancárias novas`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

if (!pgEnabled) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não definidos');
console.log(`\n🔄 Sync Sponte → Supabase | modo=${mode} | ${startDate} → ${endDate}`);

if (mode === 'matriculas' || mode === 'full') await syncMatriculas();
if (mode === 'parcelas'   || mode === 'full') await syncParcelas();
if (ESCOLA && (mode === 'contatos')) throw new Error('Modo contatos não existe para a Escola');
if (mode === 'abertas'    || mode === 'full') {
    // situação do contrato muda depois da data da matrícula (cancelou, encerrou): relê todas, senão o Integrantes da turma fica velho
    await syncMatriculas('2015-01-01', `${year}-12-31`);
    await syncAbertas(); if (!ESCOLA) await syncInpc();
}
if (mode === 'contatos') await syncContatos(Number(process.argv[3]) || 600);
if ((mode === 'alunos' || mode === 'historico' || mode === 'moodle' || mode === 'fotos') && ESCOLA) throw new Error('Prontuário só para a Faculdade por enquanto');
if (mode === 'moodle') await syncMoodle(Number(process.argv[3]) || 500);
if (mode === 'pagar') await syncPagar();
if (mode === 'cursos') { if (ESCOLA) throw new Error('Cursos só para a Faculdade'); await syncCursos(); }
if (mode === 'professores') { if (ESCOLA) throw new Error('Professores só da Faculdade'); await syncProfessores(); }
if (mode === 'alunos') await syncAlunos(Number(process.argv[3]) || 800);
if (mode === 'fotos') await syncFotos(Number(process.argv[3]) || 1500);
if (mode === 'historico') await syncHistorico(Number(process.argv[3]) || 400);

console.log('\n✅ Sync concluído!');
