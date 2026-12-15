// Gerador do site público (ficv.edu.br novo). Zero dependências: lê as tabelas site_* e o formulário do Marketing
// pela API REST (service role, só no build) e escreve HTML estático em dist/.
//
//   SUPABASE_URL=... SERVICE_KEY=... ANON_KEY=... SITE_URL=https://... [MATRICULA_BASE=https://sistema.../matricula] [NOINDEX=1] node site-publico/build.mjs [pasta-de-saida]
//
// Nada de segredo vai para o HTML: só a chave anon (pública) e o endereço da API, usados pelo formulário.
import { mkdir, writeFile, readFile, rm, copyFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import path from "node:path"
import { fileURLToPath } from "node:url"

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(process.argv[2] || path.join(AQUI, "dist"))
const { SUPABASE_URL, SERVICE_KEY, ANON_KEY } = process.env
const SITE = (process.env.SITE_URL || "").replace(/\/$/, "")
const MATRICULA_BASE = (process.env.MATRICULA_BASE || "").replace(/\/$/, "")
const MATRICULA_PADRAO = process.env.MATRICULA_PADRAO || "" // só homologação: curso sem oferta própria cai na oferta de demonstração
const NOINDEX = process.env.NOINDEX === "1"
if (!SUPABASE_URL || !SERVICE_KEY || !ANON_KEY || !SITE) { console.error("Faltam SUPABASE_URL, SERVICE_KEY, ANON_KEY ou SITE_URL."); process.exit(1) }

const H = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
async function tabela(nome, query = "select=*") {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${nome}?${query}`, { headers: H })
    if (!r.ok) throw new Error(`${nome}: HTTP ${r.status} ${await r.text()}`)
    return r.json()
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
const paras = (t) => String(t ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")
const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const corta = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" }
const NIVEL = { graduacao: "Graduação", pos: "Pós-graduação", livre: "Curso livre", extensao: "Extensão" }
const MODAL = { presencial: "Presencial", ead: "EAD", hibrido: "Híbrido" }
const NIVEL_ROTA = { graduacao: "/graduacao/", pos: "/pos-graduacao/", livre: "/cursos-livres/", extensao: "/cursos/" }
const ym = (id) => esc(id)

// selo "Conceito máximo no MEC": borda ondulada, texto girando por fora, estrelas no topo
function seloMec() {
    const pts = []
    for (let a = 0; a < 360; a += 2) { const t = (a * Math.PI) / 180, r = 74 + 4.5 * Math.cos(t * 16); pts.push(`${(120 + r * Math.sin(t)).toFixed(1)},${(120 - r * Math.cos(t)).toFixed(1)}`) }
    const estrelas = [-36, -18, 0, 18, 36].map((a) => { const t = (a * Math.PI) / 180, R = 84; return `<text transform="translate(${(120 + R * Math.sin(t)).toFixed(1)} ${(120 - R * Math.cos(t)).toFixed(1)}) rotate(${a})" text-anchor="middle" font-size="${a === 0 ? 17 : 14}" fill="#fff">★</text>` }).join("")
    return `<div class="selo" role="img" aria-label="Conceito máximo no MEC: 5 estrelas"><svg viewBox="-10 -10 260 260" aria-hidden="true"><defs><path id="selo-c" d="M120,120 m-106,0 a106,106 0 1,1 212,0 a106,106 0 1,1 -212,0"/></defs><circle cx="120" cy="120" r="128" fill="#0d1431" stroke="#e9b64a" stroke-opacity=".55" stroke-width="2"/><circle cx="120" cy="120" r="105" fill="none" stroke="#060a1f" stroke-width="30"/><g class="selo-g"><text fill="#e9b64a" font-size="13" font-weight="800" letter-spacing="2"><textPath href="#selo-c" textLength="660">CONCEITO MÁXIMO NO MEC • CONCEITO MÁXIMO NO MEC •</textPath></text></g><polygon points="${pts.join(" ")}" fill="#0d1431" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="120" cy="120" r="60" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-dasharray="3 3"/>${estrelas}<text x="120" y="90" text-anchor="middle" fill="#e9b64a" font-size="17" font-weight="800">CONCEITO</text><text x="120" y="106" text-anchor="middle" fill="#e9b64a" font-size="14" font-weight="800" letter-spacing="1">MÁXIMO</text><text x="120" y="160" text-anchor="middle" fill="none" stroke="#fff" stroke-width="2.4" font-size="62" font-weight="300">5</text><text x="120" y="178" text-anchor="middle" fill="#e9b64a" font-size="22" font-weight="800" letter-spacing="2">MEC</text></svg></div>`
}

// ---------- mídia: baixa para o próprio site (sem depender da API em tempo de acesso) ----------
const midias = new Map()
async function media(p, bucket = "site") {
    if (!p) return null
    if (/^https?:/.test(p)) return p
    const chave = bucket + "/" + p
    if (midias.has(chave)) return midias.get(chave)
    const nome = (bucket === "site" ? "" : bucket + "-") + p.replace(/[^a-zA-Z0-9._-]+/g, "-")
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/public/${bucket}/${p.split("/").map(encodeURIComponent).join("/")}`)
    if (!r.ok) { console.warn("   imagem ausente:", p); midias.set(chave, null); return null }
    await mkdir(path.join(OUT, "media"), { recursive: true })
    await writeFile(path.join(OUT, "media", nome), Buffer.from(await r.arrayBuffer()))
    midias.set(chave, `/media/${nome}`)
    return `/media/${nome}`
}

// ---------- dados ----------
const [[cfg], cursosTodos, paginasTodas, noticiasTodas, bannersTodos, popupsTodos, profsTodos, formsTodos] = await Promise.all([
    tabela("site_config"),
    tabela("site_cursos", "select=*&status=eq.publicado&order=ordem"),
    tabela("site_paginas", "select=*&status=eq.publicado"),
    tabela("site_noticias", "select=*&status=eq.publicado&order=publicado_em.desc"),
    tabela("site_banners", "select=*&ativo=eq.true&order=ordem"),
    tabela("site_popups", "select=*&ativo=eq.true"),
    tabela("site_professores", "select=*&ativo=eq.true"),
    tabela("marketing_forms", "select=id,slug,name,course_id,fields,lgpd_enabled,lgpd_text&ativo=eq.true&order=id"),
])
const agora = Date.now()
const noAr = (x) => (!x.inicio_em || new Date(x.inicio_em).getTime() <= agora) && (!x.fim_em || new Date(x.fim_em).getTime() > agora)
const banners = bannersTodos.filter(noAr)
const popups = popupsTodos.filter(noAr)
for (const p of popups) p._im = await media(p.imagem_url)
const profPorId = new Map(profsTodos.map((p) => [p.id, p]))
const formDoCurso = (c) => formsTodos.find((f) => f.course_id && f.course_id === c.course_id && /-\s*site$/i.test(f.name)) || formsTodos.find((f) => f.slug === "site-contato")
const formGeral = formsTodos.find((f) => f.slug === "site-contato")
// polos que aparecem no mapa (só campos públicos; nunca token, Pix ou dados do responsável)
let polosSite = []
try { polosSite = await tabela("polos", "select=codigo,nome,cidade,uf,latitude,longitude,site_capa_path,site_cursos,site_endereco,site_telefone,site_whatsapp,site_email,site_horario,site_descricao&ativo=eq.true&publicar_site=eq.true&order=uf,cidade") } catch (e) { console.warn("polos:", e.message) }
const logoUrl = (await media(cfg.logo_url)) || "/img/logo.png"
const ogImg = (await media(cfg.og_imagem_url)) || null
const NOME = cfg.nome || "Faculdade Internacional Cidade Viva"
const end = cfg.endereco || {}
const enderecoTxt = end.rua ? `${end.rua}, ${end.numero ?? ""} – ${end.bairro ?? ""}, ${end.cidade ?? ""}/${end.uf ?? ""} · CEP ${end.cep ?? ""}` : ""
const waNum = String(cfg.whatsapp || "").replace(/\D/g, "")
const waLink = waNum ? `https://wa.me/${waNum.startsWith("55") ? waNum : "55" + waNum}` : ""
const mk = cfg.ids_marketing || {}
const paginasMenu = paginasTodas.filter((p) => p.no_menu && p.slug && p.slug !== "contato").sort((a, b) => (a.slug === "quem-somos" ? -1 : b.slug === "quem-somos" ? 1 : a.titulo.localeCompare(b.titulo)))
const pagina = (slug) => paginasTodas.find((p) => p.slug === slug)

const URLS = []   // para o sitemap: [caminho, lastmod, prioridade]
const arquivos = []

// ---------- peças ----------
const chamaMatricula = (c) => { const sl = c.mat_oferta_slug || MATRICULA_PADRAO; return sl && MATRICULA_BASE ? `${MATRICULA_BASE}/${encodeURIComponent(sl)}` : null }

function cabeca({ titulo, desc, caminho, og, jsonld = [], noindex = false }) {
    const url = SITE + caminho
    const t = esc(titulo)
    const d = esc(corta(desc || cfg.descricao || "", 160))
    const img = og || ogImg
    const ld = jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("")
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title><meta name="description" content="${d}"><link rel="canonical" href="${esc(url)}">
${NOINDEX || noindex ? '<meta name="robots" content="noindex,nofollow">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}
<meta name="theme-color" content="#0d1431"><meta name="color-scheme" content="light">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(NOME)}"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:url" content="${esc(url)}">${img ? `<meta property="og:image" content="${esc(img.startsWith("http") ? img : SITE + img)}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/img/simbolo.png"><link rel="apple-touch-icon" href="/img/simbolo.png">
<script>document.documentElement.classList.add("js")</script><link rel="stylesheet" href="/estilo.css?v=${VER}">${ld}</head>`
}

function menuLinks() {
    return [
        ["/graduacao/", "Graduação"], ["/pos-graduacao/", "Pós-graduação"], ["/cursos-livres/", "Cursos livres"],
        ...(polosSite.length ? [["/polos/", "Polos"]] : []),
    ]
}

function topo() {
    const inst = paginasMenu.map((p) => `<a href="/${esc(p.slug)}/">${esc(p.titulo)}</a>`).join("")
    const links = menuLinks().map(([u, r]) => `<a href="${u}">${r}</a>`).join("")
    const noticias = noticiasTodas.length ? `<a href="/noticias/">Notícias</a>` : ""
    const gav = menuLinks().map(([u, r]) => `<a href="${u}">${r}</a>`).join("") +
        (paginasMenu.length ? `<p class="gt">Institucional</p>${inst}` : "") + (noticiasTodas.length ? `<a href="/noticias/">Notícias</a>` : "") +
        `<a href="/contato/">Fale conosco</a><p class="gt">Alunos</p><a href="https://portal.ficv.edu.br/">Portal do Aluno</a><a href="https://ead.cidadeviva.org/">Ambiente Virtual</a>`
    return `<a class="sr" href="#principal">Ir para o conteúdo</a>
<header class="cab"><div class="c"><a class="logo" href="/" aria-label="${esc(NOME)}, página inicial"><img src="${esc(logoUrl)}" alt="${esc(NOME)}" width="105" height="45"></a>
<nav class="nav" aria-label="Principal">${links}${paginasMenu.length ? `<details><summary>Institucional</summary><div>${inst}</div></details>` : ""}${noticias}<a href="/contato/">Fale conosco</a></nav>
<div class="acoes"><button class="menu-bt" aria-label="Abrir menu" aria-expanded="false" type="button">☰</button></div></div></header>
<div class="gav" aria-label="Menu"><div class="gi">${gav}<a class="bt p gm" href="${MATRICULA_PADRAO && MATRICULA_BASE ? `${MATRICULA_BASE}/${encodeURIComponent(MATRICULA_PADRAO)}` : "/cursos/"}">Matricule-se</a></div></div>`
}

function rodape() {
    const cur = (n) => cursosTodos.filter((c) => c.nivel === n).slice(0, 6).map((c) => `<a href="/cursos/${esc(c.slug)}/">${esc(c.nome.replace(/^(Pós-graduação|Pós-Graduação|Graduação|Bacharelado) (em )?/, ""))}</a>`).join("")
    const inst = paginasTodas.filter((p) => p.slug && p.slug !== "politica-de-privacidade").map((p) => `<a href="/${esc(p.slug)}/">${esc(p.titulo)}</a>`).join("")
    return `<footer class="rod"><div class="c"><div class="g">
<div class="lg"><img src="${esc(logoUrl)}" alt="${esc(NOME)}" width="112" height="48" loading="lazy"><p>${esc(cfg.descricao || "")}</p></div>
<div><h4>Graduação</h4>${cur("graduacao")}<a href="/graduacao/">Ver todas</a></div>
<div><h4>Pós-graduação</h4>${cur("pos")}<a href="/pos-graduacao/">Ver todas</a></div>
<div><h4>Institucional</h4>${inst}<a href="/politica-de-privacidade/">Política de privacidade</a>${cfg.emec_url ? `<a href="${esc(cfg.emec_url)}" rel="noopener">Consulta e-MEC</a>` : ""}<a href="https://diplomas.somosb4.com.br/validar" rel="noopener">Validação de diplomas</a></div>
<div><h4>Alunos</h4><a href="https://portal.ficv.edu.br/" rel="noopener">Portal do Aluno</a><a href="https://ead.cidadeviva.org/" rel="noopener">Ambiente Virtual</a><a href="https://ficv.i10bibliotecas.com.br/" rel="noopener">Biblioteca</a><a href="https://periodicos.ficv.edu.br/" rel="noopener">Revista acadêmica</a></div>
<div><h4>Contato</h4>${cfg.telefone ? `<a href="tel:+55${esc(String(cfg.telefone).replace(/\D/g, ""))}">${esc(cfg.telefone)}</a>` : ""}${waLink ? `<a href="${waLink}" rel="noopener">WhatsApp</a>` : ""}${cfg.email ? `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : ""}<p>${esc(enderecoTxt)}</p></div>
</div><p class="fim">© ${new Date().getFullYear()} ${esc(NOME)}. Todos os direitos reservados. Mantida pela Fundação Cidade Viva.</p></div></footer>`
}

function formHtml(f, { id, botao = "Quero receber informações", curso = "" } = {}) {
    if (!f) return `<p class="lead">Formulário indisponível no momento. Fale conosco pelos canais de atendimento.</p>`
    const campos = (f.fields || []).map((c) => {
        if (c.type === "static_text") return `<p class="lead" style="font-size:.95rem">${esc(c.label || "")}</p>`
        if (c.type === "spacer") return ""
        const req = c.required ? " required" : ""
        const rot = `${esc(c.label || c.id)}${c.required ? "" : " (opcional)"}`
        const nm = `data-f="${esc(c.id)}"`
        if (c.type === "select") return `<label>${rot}<select ${nm}${req}><option value="">Selecione</option>${(c.options || []).map((o) => `<option>${esc(typeof o === "string" ? o : o.label ?? o.value)}</option>`).join("")}</select></label>`
        if (c.type === "checkbox") return `<label class="ck"><input type="checkbox" ${nm}${req}><span>${esc(c.label || c.id)}</span></label>`
        if (c.type === "radio") return `<fieldset style="border:0;padding:0"><legend style="font-size:.88rem;color:var(--mu);margin:14px 0 6px">${rot}</legend>${(c.options || []).map((o) => { const v = typeof o === "string" ? o : o.label ?? o.value; return `<label class="ck"><input type="radio" name="${esc(c.id)}-${id}" ${nm} value="${esc(v)}"${req}><span>${esc(v)}</span></label>` }).join("")}</fieldset>`
        const tipo = c.type === "phone" ? "tel" : c.type === "email" ? "email" : "text"
        const auto = c.role === "name" ? "name" : c.role === "email" ? "email" : c.role === "whatsapp" ? "tel-national" : "off"
        return `<label>${rot}<input type="${tipo}" ${nm}${req} autocomplete="${auto}"${tipo === "tel" ? ' inputmode="tel" placeholder="(83) 9 0000-0000"' : ""}></label>`
    }).join("")
    const lgpd = f.lgpd_enabled ? `<label class="ck"><input type="checkbox" data-f="lgpd" required><span>${esc(f.lgpd_text || "Autorizo o contato e o tratamento dos meus dados conforme a LGPD.")} <a href="/politica-de-privacidade/">Política de privacidade</a></span></label>` : ""
    return `<form class="fm" id="${esc(id || "contato")}" data-slug="${esc(f.slug)}">${campos}${lgpd}<input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="bt p g" type="submit">${esc(botao)}</button><p class="msg" role="status" aria-live="polite"></p></form>`
}

function popupsJson(caminho) {
    const lista = popups.map((p) => ({
        id: p.id.slice(0, 8), t: p.tipo, ti: esc(p.titulo || ""), tx: esc(p.texto || ""), im: p._im || "",
        bt: esc(p.botao_texto || ""), bu: p.formulario_id ? "#contato" : esc(p.botao_url || ""), g: p.gatilho, a: p.atraso_seg, freq: p.frequencia_dias,
        p: p.paginas || [], i: p.inicio_em ? Date.parse(p.inicio_em) : 0, f: p.fim_em ? Date.parse(p.fim_em) : 0,
    }))
    return lista
}

// fundos das seções: branca, amarelinho, branca, azul claro (amarelinho e azul nunca ficam juntos)
const CICLO_FUNDO = ["sec", "sec alt", "sec", "sec az"]
const alternaFundos = (html) => { let i = 0; return html.replace(/<section class="sec(?: alt)? ?"/g, () => `<section class="${CICLO_FUNDO[i++ % 4]}"`) }
function pagina_html({ titulo, desc, caminho, corpo, jsonld = [], og, fixa = "", noindex = false }) {
    corpo = alternaFundos(corpo)
    const cfgJs = { api: SUPABASE_URL_PUBLICA, anon: ANON_KEY, popups: popupsJson(caminho), m: { gtm: mk.gtm || "", ga4: mk.ga4 || "", pixel: mk.meta_pixel || "" } }
    return `${cabeca({ titulo, desc, caminho, og, jsonld, noindex })}<body>${topo()}<main id="principal">${corpo}</main>${rodape()}${fixa}<a class="bt p flut" href="/cursos/">Quero ser aluno</a>
<script>window.__FICV=${JSON.stringify(cfgJs).replace(/</g, "\\u003c")}</script><script src="/app.js?v=${VER}" defer></script></body></html>`
}

async function escreve(caminho, html, { sitemap = true, prioridade = "0.6", mod } = {}) {
    const arq = caminho.endsWith("/") ? caminho + "index.html" : caminho
    const dest = path.join(OUT, arq)
    await mkdir(path.dirname(dest), { recursive: true })
    await writeFile(dest, html)
    if (sitemap) URLS.push([caminho, mod, prioridade])
    arquivos.push(arq)
}

// ---------- cartões ----------
const semPrefixo = (n) => String(n).replace(/^(Pós-graduação|Pós-Graduação|Graduação|Bacharelado|Licenciatura|MBA) (em |de )?/, "")
async function cartao(c, polo = "") {
    const im = await media(c.imagem_url)
    const mat0 = chamaMatricula(c)
    const mat = mat0 && polo ? `${mat0}?polo=${encodeURIComponent(polo)}` : mat0
    const sel = [MODAL[c.modalidade]].filter(Boolean).map((x) => `<span class="tg">${esc(x)}</span>`).join("")
    const fatos = [["Certificação", NIVEL[c.nivel]], ["Duração", c.duracao_meses && `${c.duracao_meses} meses`], ["Investimento", c.valor_parcela && `${c.num_parcelas > 1 ? `${c.num_parcelas}× ` : ""}${brl(c.valor_parcela)}`]].filter((x) => x[1])
    const fundo = im ? `<img src="${esc(im)}" alt="" loading="lazy" width="640" height="800">` : `<img class="sm" src="/img/simbolo.png" alt="" width="96" height="96">`
    return `<article class="cp rv${im ? "" : " sf"}" data-nivel="${esc(c.nivel)}"><div class="fd">${fundo}</div><div class="tx">${sel ? `<div class="tgs">${sel}</div>` : ""}<h3><a href="/cursos/${esc(c.slug)}/${polo ? `?polo=${encodeURIComponent(polo)}` : ""}">${esc(semPrefixo(c.nome))}</a></h3><dl>${fatos.map(([k, v]) => `<div><dt>${k}:</dt><dd>${esc(v)}</dd></div>`).join("")}</dl><div class="ac"><a class="bt s" href="/cursos/${esc(c.slug)}/${polo ? `?polo=${encodeURIComponent(polo)}` : ""}">Saiba mais</a><a class="bt p" href="${mat ? esc(mat) : `/cursos/${esc(c.slug)}/#informacoes`}">Inscreva-se</a></div></div></article>`
}
const grade = async (lista, polo = "") => `<div class="grade">${(await Promise.all(lista.map((c) => cartao(c, polo)))).join("")}</div>`

const carrossel = async (lista) => `<div class="cr" data-cr><div class="cr-t" tabindex="0" aria-label="Cursos">${(await Promise.all(lista.map((c) => cartao(c)))).join("")}</div><button type="button" class="cr-b cr-p" aria-label="Anterior">‹</button><button type="button" class="cr-b cr-n" aria-label="Próximo">›</button></div>`

// ---------- JSON-LD ----------
const orgLd = {
    "@context": "https://schema.org", "@type": ["CollegeOrUniversity", "EducationalOrganization"], "@id": SITE + "/#org", name: NOME, url: SITE + "/",
    logo: SITE + "/img/logo.png", description: cfg.descricao || undefined, telephone: cfg.telefone || undefined, email: cfg.email || undefined,
    address: end.rua ? { "@type": "PostalAddress", streetAddress: `${end.rua}, ${end.numero ?? ""}`, addressLocality: end.cidade, addressRegion: end.uf, postalCode: end.cep, addressCountry: "BR" } : undefined,
    parentOrganization: { "@type": "Organization", name: "Fundação Cidade Viva" },
}
const crumb = (itens) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: itens.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: SITE + u })) })

// ---------- build ----------
const VER = createHash("sha1").update(await readFile(path.join(AQUI, "estilo.css"))).update(await readFile(path.join(AQUI, "app.js"))).digest("hex").slice(0, 8)
const SUPABASE_URL_PUBLICA = process.env.API_PUBLICA || SUPABASE_URL
await rm(OUT, { recursive: true, force: true })
await mkdir(path.join(OUT, "img"), { recursive: true })
await copyFile(path.join(AQUI, "estilo.css"), path.join(OUT, "estilo.css"))
await copyFile(path.join(AQUI, "app.js"), path.join(OUT, "app.js"))
for (const a of ["simbolo.png", "logo.png"]) await copyFile(path.join(AQUI, "img", a), path.join(OUT, "img", a))

// Home
{
    const destaques = cursosTodos.filter((c) => c.destaque)
    const sl = []
    for (const b of banners.filter((b) => b.posicao === "home")) {
        const d = await media(b.imagem_desktop), m = await media(b.imagem_mobile)
        if (!d && !m) continue
        const pic = `<picture>${m && d ? `<source media="(max-width:700px)" srcset="${esc(m)}">` : ""}<img src="${esc(d || m)}" alt="${esc(b.titulo)}" ${sl.length ? 'loading="lazy"' : 'fetchpriority="high"'} width="1920" height="700"></picture>`
        sl.push(b.link_url ? `<a href="${esc(b.link_url)}">${pic}</a>` : `<div>${pic}</div>`)
    }
    const qs = pagina("quem-somos")
    const pil = qs?.blocos?.find((b) => b.tipo === "destaques")
    const ICO = {
        capelo: '<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
        globo: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/>',
        livro: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3Z"/>',
        pasta: '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
        estrela: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z"/>',
    }
    const icone = (t, i) => {
        const n = String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        const k = /excel|academ|qualidade|docente/.test(n) ? "capelo" : /internac|mundo|global/.test(n) ? "globo" : /cosmov|biblic|biblia|teolog|fe\b/.test(n) ? "livro" : /emprega|carreira|mercado|profission/.test(n) ? "pasta" : ["capelo", "globo", "livro", "pasta"][i % 4] || "estrela"
        return `<svg class="ic" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`
    }
    const pilHtml = pil ? `<div class="pil">${String(pil.texto).split("\n").map((l) => l.split("|")).filter((x) => x[1]).map(([t, d], i) => `<div>${icone(t, i)}<h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join("")}</div>` : ""
    const secCurso = async (nivel, titulo, sub) => {
        const l = cursosTodos.filter((c) => c.nivel === nivel)
        return l.length ? `<section class="sec ${nivel === "pos" ? "alt" : ""}"><div class="c"><p class="sobre">${esc(sub)}</p><h2>${esc(titulo)}</h2>${await grade(l)}<p style="margin-top:1.4rem"><a class="bt s" href="${NIVEL_ROTA[nivel]}">Ver todos</a></p></div></section>` : ""
    }
    const tt = (a, bb) => `<h2 class="d">${esc(a)} <b>${esc(bb)}</b></h2>`
    const nivelAcordeao = (nivel, titulo) => { const l = cursosTodos.filter((c) => c.nivel === nivel); return l.length ? `<details class="nv"${nivel === "graduacao" ? " open" : ""}><summary>${titulo}</summary><div class="lst">${l.map((c) => `<a href="/cursos/${esc(c.slug)}/">${esc(c.nome)}</a>`).join("")}<a href="${NIVEL_ROTA[nivel]}"><b>Ver todos →</b></a></div></details>` : "" }
    const heroPoster = await media(cfg.hero_video_poster_url)
    const heroArquivo = await media(cfg.hero_video_url)
    const ytId = String(cfg.hero_video_url || "").match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/)?.[1]
    const vmId = String(cfg.hero_video_url || "").match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1]
    const heroFundo = heroPoster ? ` style="background-image:url(${esc(heroPoster)})"` : ""
    const heroVideo = !cfg.hero_video_url ? ""
        : ytId ? `<div class="hv hv-e" aria-hidden="true" data-yt="${ytId}"${heroFundo}></div>`
        : vmId ? `<div class="hv hv-e" aria-hidden="true" data-vm="${vmId}"${heroFundo}></div>`
        : `<video class="hv" muted loop playsinline preload="none" aria-hidden="true" data-src="${esc(heroArquivo || "")}"${heroPoster ? ` poster="${esc(heroPoster)}"` : ""}></video>`
    const heroTitulo = String(cfg.hero_titulo || "Formamos *líderes* que transformam o mundo").split("*").map((t, i) => (i % 2 ? `<em>${esc(t)}</em>` : esc(t))).join("")
    const corpo = `
${sl.length ? `<section class="ban" aria-label="Destaques"><div class="sl">${sl.join("")}</div></section>` : ""}
<section class="hero${cfg.hero_video_url ? " cv" : ""}">${heroVideo}<div class="c"><p class="sobre">${esc(cfg.hero_sobre || "Faculdade em João Pessoa · Graduação, pós e cursos livres")}</p>
<h1>${heroTitulo}</h1>
<p class="lead">${esc(cfg.hero_texto || "Cosmovisão cristã e excelência acadêmica em cursos presenciais e a distância. Escolha seu curso e fale com a gente.")}</p>
<div class="btns"><a class="bt p" href="/cursos/">Ver cursos</a><a class="bt s" href="#contato">Fale com um consultor</a></div>
<div class="faixa"><span>Reconhecida pelo MEC</span><span>Professores mestres e doutores</span><span>Cosmovisão cristã</span></div></div>${seloMec()}</section>
${cursosTodos.length ? `<section class="sec"><div class="c">${tt("Nossos cursos", "principais")}${await carrossel([...destaques, ...cursosTodos.filter((c) => !c.destaque)])}</div></section>` : ""}
<section class="sec"><div class="c nivs"><div class="rv">${tt("Graduação e", "pós-graduação")}<p class="lead">Escolha o curso pelo seu momento de carreira. Em todas as formações da FICV, base acadêmica reconhecida pelo MEC e cosmovisão cristã entram na mesma grade.</p></div>
<div class="rv">${nivelAcordeao("graduacao", "Graduação")}${nivelAcordeao("pos", "Pós-graduação")}${nivelAcordeao("livre", "Cursos livres")}</div></div></section>
<section class="sec alt"><div class="c"><div style="text-align:center;margin-inline:auto">${tt("Conheça a plataforma", "que acompanha sua formação")}<p class="lead" style="margin-inline:auto">Aulas, materiais, atividades e avaliações em um só lugar, no celular ou no computador. Uma plataforma própria, simples e acessível.</p></div>
<div class="plat rv"><div class="pl"><b>Ambiente Virtual de Aprendizagem</b><i>▶</i><u></u></div>
<ul><li class="prog"><em>1/7</em>Seu progresso</li><li class="ok"><span>✓</span><div><small>Texto</small>Boas-vindas e como estudar</div></li><li class="on"><span>▶</span><div><small>Vídeo</small>Fundamentos da cosmovisão cristã</div></li><li><span>🎧</span><div><small>Podcast</small>Aula em áudio: aplicando no dia a dia</div></li><li><span>💬</span><div><small>Fórum</small>Debate com a turma</div></li></ul></div></div></section>
<section class="sec"><div class="c">${tt("Por que", "a FICV")}${pilHtml}</div></section>
<section class="sec"><div class="c duas"><div class="rv"><p class="sobre">Conheça a FICV</p><h2>As graduações em Direito e Teologia, um curso atual, prático e cristão</h2><p class="lead">Assista e conheça a proposta da Faculdade Internacional Cidade Viva.</p></div>
<div class="vd rv"><button type="button" data-id="y9Ss1JsPjOg" aria-label="Assistir ao vídeo institucional"><span>▶</span></button></div></div></section>
${noticiasTodas.length ? `<section class="sec alt"><div class="c">${tt("Novidades", "da FICV")}<div class="grade">${(await Promise.all(noticiasTodas.slice(0, 3).map(cartaoNoticia))).join("")}</div></div></section>` : ""}
<section class="sec" id="contato"><div class="c duas"><div class="rv">${tt("Tire suas dúvidas", "e conheça as condições")}<p class="lead">Deixe seus dados que nossa equipe retorna pelo WhatsApp.</p></div><div class="rv">${formHtml(formGeral, { id: "f-home", botao: "Quero falar com a FICV" })}</div></div></section>`
    await escreve("/", pagina_html({
        titulo: `${NOME} | Graduação, Pós-graduação e Cursos Livres`,
        desc: cfg.descricao, caminho: "/", corpo, jsonld: [orgLd, { "@context": "https://schema.org", "@type": "WebSite", name: NOME, url: SITE + "/", inLanguage: "pt-BR" }],
    }), { prioridade: "1.0" })
}

function cartaoNoticia(n) {
    return media(n.imagem_url).then((im) => `<a class="cc rv" href="/noticias/${esc(n.slug)}/">${im ? `<div class="im"><img src="${esc(im)}" alt="" loading="lazy" width="640" height="360"></div>` : ""}<span class="lb">${esc(n.categoria)}${n.publicado_em ? " · " + new Date(n.publicado_em).toLocaleDateString("pt-BR") : ""}</span><h3>${esc(n.titulo)}</h3><p>${esc(corta(n.resumo, 120))}</p><span class="go">Ler →</span></a>`)
}

// Listas por nível
const filtros = (atual) => `<nav class="filtros" aria-label="Filtrar por nível">${[["/cursos/", "Todos"], ["/graduacao/", "Graduação"], ["/pos-graduacao/", "Pós-graduação"], ["/cursos-livres/", "Cursos livres"]].map(([u, r]) => `<a href="${u}"${u === atual ? " aria-current=page" : ""}>${r}</a>`).join("")}</nav>`
const LISTAS = [
    ["/cursos/", "Todos os cursos", null, "Cursos de graduação, pós-graduação e cursos livres da Faculdade Internacional Cidade Viva, em João Pessoa e a distância.", "Cursos da FICV: graduação, pós-graduação e cursos livres"],
    ["/graduacao/", "Graduação", "graduacao", "Graduação presencial e EAD na FICV: Teologia, Direito e Psicologia, com reconhecimento do MEC.", "Graduação em João Pessoa e EAD | FICV"],
    ["/pos-graduacao/", "Pós-graduação", "pos", "Pós-graduação 100% EAD da FICV, com professores mestres e doutores e cosmovisão cristã.", "Pós-graduação EAD | FICV"],
    ["/cursos-livres/", "Cursos livres", "livre", "Cursos livres da FICV com certificado, no seu ritmo e com acesso por 3 anos.", "Cursos livres online com certificado | FICV"],
]
for (const [rota, h, nivel, lead, titulo] of LISTAS) {
    const l = nivel ? cursosTodos.filter((c) => c.nivel === nivel) : cursosTodos
    const corpo = `<section class="sec"><div class="c"><nav class="mig" aria-label="Você está em"><a href="/">Início</a> › ${esc(h)}</nav><h1 style="margin-top:1rem">${esc(h)}</h1><p class="lead">${esc(lead)}</p>${filtros(rota)}${l.length ? await grade(l) : `<p class="lead">Em breve novos cursos.</p>`}</div></section>`
    await escreve(rota, pagina_html({
        titulo: titulo, desc: lead, caminho: rota, corpo,
        jsonld: [orgLd, crumb([["Início", "/"], [h, rota]]), { "@context": "https://schema.org", "@type": "ItemList", itemListElement: l.map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/cursos/${c.slug}/`, name: c.nome })) }],
    }), { prioridade: "0.8" })
}

// Cursos
const mdCursos = []
for (const c of cursosTodos) {
    const rota = `/cursos/${c.slug}/`
    const f = formDoCurso(c)
    const mat = chamaMatricula(c)
    const im = await media(c.imagem_url)
    const profs = (c.professores || []).map((id) => profPorId.get(id)).filter(Boolean)
    const fatos = [["Modalidade", MODAL[c.modalidade]], ["Duração", c.duracao_meses && `${c.duracao_meses} meses`], ["Carga horária", c.carga_horaria && `${c.carga_horaria} horas`], ["Disciplinas", c.num_disciplinas], ["Início", c.inicio_texto]].filter((x) => x[1])
    const preco = c.valor_parcela
        ? `<div class="v">${c.num_parcelas > 1 ? `${c.num_parcelas}× de ` : ""}${brl(c.valor_parcela)}</div>${c.texto_preco ? `<small>${esc(c.texto_preco)}</small>` : "<small></small>"}`
        : `<div class="v" style="font-size:1.3rem">Consulte as condições</div><small>${esc(c.texto_preco || "")}</small>`
    const botoes = `${mat ? `<a class="bt p g" href="${esc(mat)}" rel="noopener">Matricule-se agora</a>` : `<a class="bt p g" href="#informacoes">Quero me matricular</a>`}${mat ? `<a class="bt s g" href="#informacoes">Tirar dúvidas</a>` : ""}${waLink ? `<a class="bt s g" href="${waLink}?text=${encodeURIComponent("Olá! Quero saber mais sobre " + c.nome)}" rel="noopener">Falar no WhatsApp</a>` : ""}`
    const matriz = (c.matriz || []).filter((m) => m.disciplinas?.length).map((m, i) => `<details class="ac"${i === 0 ? " open" : ""}><summary>${esc(m.eixo)}</summary><div class="in"><ul>${m.disciplinas.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div></details>`).join("")
    const faq = (c.faq || []).filter((q) => q.pergunta && q.resposta)
    const ini = (n) => esc(String(n).split(" ").filter((p) => /^[A-ZÁ-Ú]/.test(p)).slice(0, 2).map((p) => p[0]).join(""))
    const corpo = `
<div class="pl-hero hc${im ? " com-capa" : ""}">${im ? `<img class="pl-bg" src="${esc(im)}" alt="" width="1920" height="720" fetchpriority="high">` : ""}<div class="c"><nav class="mig" aria-label="Você está em"><a href="/">Início</a> › <a href="${NIVEL_ROTA[c.nivel]}">${esc(NIVEL[c.nivel])}</a> › ${esc(c.nome)}</nav>
<div class="ch"><div><p class="sobre">${esc(NIVEL[c.nivel])} · ${esc(MODAL[c.modalidade])}</p><h1>${esc(c.nome)}</h1><p class="lead">${esc(c.resumo || "")}</p>
<div class="fatos">${fatos.map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`).join("")}</div></div>
<aside class="preco" aria-label="Investimento">${preco}${botoes}</aside></div></div></div>
${c.descricao ? `<section class="sec alt"><div class="c txt"><h2>Sobre o curso</h2><div style="margin-top:1rem">${paras(c.descricao)}</div>${c.publico_alvo ? `<h3 style="margin-top:1.6rem">Para quem é</h3><div style="margin-top:.5rem">${paras(c.publico_alvo)}</div>` : ""}${c.coordenacao ? `<p style="margin-top:1.4rem"><b>Coordenação:</b> ${esc(c.coordenacao)}</p>` : ""}</div></section>` : ""}
${(c.diferenciais || []).length ? `<section class="sec"><div class="c"><h2>Por que fazer na FICV</h2><div class="dif">${c.diferenciais.map((d) => `<div><h3>${esc(d.titulo)}</h3>${d.texto ? `<p>${esc(d.texto)}</p>` : ""}</div>`).join("")}</div></div></section>` : ""}
${matriz ? `<section class="sec alt"><div class="c txt"><h2>Matriz curricular</h2><div style="margin-top:1rem">${matriz}</div></div></section>` : ""}
${profs.length ? `<section class="sec"><div class="c"><h2>Corpo docente</h2><div class="prof">${(await Promise.all(profs.map(async (p) => { const ph = await media(p.foto_url); return `<div>${ph ? `<img src="${esc(ph)}" alt="" loading="lazy" width="56" height="56">` : `<span class="av">${ini(p.nome)}</span>`}<div><h3>${esc((p.titulacao ? p.titulacao + " " : "") + p.nome)}</h3>${p.mini_bio ? `<p>${esc(corta(p.mini_bio, 190))}</p>` : ""}</div></div>` }))).join("")}</div></div></section>` : ""}
${faq.length ? `<section class="sec alt"><div class="c txt"><h2>Perguntas frequentes</h2><div style="margin-top:1rem">${faq.map((q) => `<details class="ac"><summary>${esc(q.pergunta)}</summary><div class="in">${paras(q.resposta)}</div></details>`).join("")}</div></div></section>` : ""}
<section class="sec" id="informacoes"><div class="c duas"><div><p class="sobre">Matrículas abertas</p><h2>Quero saber mais sobre ${esc(c.nome.replace(/^(Pós-graduação|Pós-Graduação|Graduação|Bacharelado) (em )?/, ""))}</h2><p class="lead">Preencha e nossa equipe retorna pelo WhatsApp com valores, bolsas e próximos passos.</p></div><div>${formHtml(f, { id: "f-curso" })}</div></div></section>`
    const ld = [orgLd, crumb([["Início", "/"], [NIVEL[c.nivel], NIVEL_ROTA[c.nivel]], [c.nome, rota]]), {
        "@context": "https://schema.org", "@type": "Course", name: c.nome, description: c.resumo || c.descricao?.slice(0, 300), url: SITE + rota, inLanguage: "pt-BR",
        provider: { "@type": "CollegeOrUniversity", name: NOME, sameAs: SITE + "/" }, educationalLevel: NIVEL[c.nivel],
        offers: c.valor_parcela ? { "@type": "Offer", category: "Paid", priceCurrency: "BRL", price: String(c.valor_parcela), url: SITE + rota, availability: "https://schema.org/InStock", description: c.num_parcelas > 1 ? `${c.num_parcelas} parcelas mensais` : undefined } : undefined,
        timeRequired: c.duracao_meses ? `P${c.duracao_meses}M` : undefined, numberOfCredits: c.carga_horaria || undefined,
        hasCourseInstance: { "@type": "CourseInstance", courseMode: c.modalidade === "ead" ? "online" : "onsite", courseWorkload: c.carga_horaria ? `PT${c.carga_horaria}H` : undefined, ...(c.modalidade !== "ead" && end.cidade ? { location: { "@type": "Place", name: NOME, address: `${end.cidade}/${end.uf}` } } : {}) },
    }]
    if (faq.length) ld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((q) => ({ "@type": "Question", name: q.pergunta, acceptedAnswer: { "@type": "Answer", text: q.resposta } })) })
    const fixa = `<div class="fixa">${mat ? `<a class="bt p" href="${esc(mat)}" rel="noopener">Matricule-se</a>` : `<a class="bt p" href="#informacoes">Quero me matricular</a>`}${waLink ? `<a class="bt s" href="${waLink}?text=${encodeURIComponent("Olá! Quero saber mais sobre " + c.nome)}" rel="noopener">WhatsApp</a>` : ""}</div>`
    await escreve(rota, pagina_html({ titulo: c.seo_titulo || `${c.nome} | FICV`, desc: c.seo_descricao || c.resumo, caminho: rota, corpo, jsonld: ld, og: im, fixa }), { mod: c.atualizado_em, prioridade: "0.9" })
    // versão em texto para IAs
    const md = [`# ${c.nome}`, ``, `- Nível: ${NIVEL[c.nivel]}`, `- Modalidade: ${MODAL[c.modalidade]}`, c.duracao_meses && `- Duração: ${c.duracao_meses} meses`, c.carga_horaria && `- Carga horária: ${c.carga_horaria} horas`, c.num_disciplinas && `- Disciplinas: ${c.num_disciplinas}`, c.valor_parcela && `- Investimento: ${c.num_parcelas > 1 ? c.num_parcelas + " parcelas de " : ""}${brl(c.valor_parcela)}${c.texto_preco ? " (" + c.texto_preco + ")" : ""}`, c.coordenacao && `- Coordenação: ${c.coordenacao}`, c.inicio_texto && `- Início: ${c.inicio_texto}`, `- Instituição: ${NOME}, João Pessoa/PB`, `- Página: ${SITE}${rota}`, ``, c.resumo || "", ``, c.descricao || "", c.publico_alvo ? `\n## Para quem é\n${c.publico_alvo}` : "",
        (c.diferenciais || []).length ? `\n## Diferenciais\n${c.diferenciais.map((d) => `- ${d.titulo}${d.texto ? ": " + d.texto : ""}`).join("\n")}` : "",
        (c.matriz || []).some((m) => m.disciplinas?.length) ? `\n## Matriz curricular\n${c.matriz.filter((m) => m.disciplinas?.length).map((m) => `### ${m.eixo}\n${m.disciplinas.map((d) => `- ${d}`).join("\n")}`).join("\n\n")}` : "",
        faq.length ? `\n## Perguntas frequentes\n${faq.map((q) => `**${q.pergunta}**\n${q.resposta}`).join("\n\n")}` : ""].filter((x) => x !== false && x !== null && x !== undefined).join("\n")
    await mkdir(path.join(OUT, "cursos"), { recursive: true })
    await writeFile(path.join(OUT, "cursos", `${c.slug}.md`), md)
    mdCursos.push(c)
}

// Páginas
for (const p of paginasTodas) {
    if (!p.slug) continue
    const rota = `/${p.slug}/`
    let partes = ""
    for (const b of p.blocos || []) {
        if (b.tipo === "titulo") partes += `<section class="sec" style="padding-bottom:0"><div class="c"><nav class="mig" aria-label="Você está em"><a href="/">Início</a> › ${esc(p.titulo)}</nav><h1 style="margin-top:1rem">${esc(b.titulo || p.titulo)}</h1>${b.texto ? `<p class="lead">${esc(b.texto)}</p>` : ""}</div></section>`
        else if (b.tipo === "texto") {
            const linhas = String(b.texto || "").split("\n").filter(Boolean)
            const lista = linhas.length > 2 && !/[.!?]$/.test(linhas[0].slice(0, -1)) && linhas.every((l) => l.length < 400) && !/\n\n/.test(b.texto)
            partes += `<section class="sec" style="padding:28px 0"><div class="c txt">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ""}<div style="margin-top:.8rem">${lista ? `<ul style="padding-left:1.2rem;color:inherit">${linhas.map((l) => `<li style="margin:.5rem 0">${esc(l)}</li>`).join("")}</ul>` : paras(b.texto)}</div></div></section>`
        } else if (b.tipo === "destaques") partes += `<section class="sec alt"><div class="c">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ""}<div class="pil">${String(b.texto || "").split("\n").map((l) => l.split("|")).filter((x) => x[1]).map(([t, d]) => `<div><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join("")}</div></div></section>`
        else if (b.tipo === "formulario") partes += `<section class="sec"><div class="c duas"><div><h2>${esc(b.titulo || "Fale conosco")}</h2>${cfg.telefone ? `<p class="lead">Telefone: <a href="tel:+55${esc(String(cfg.telefone).replace(/\D/g, ""))}">${esc(cfg.telefone)}</a></p>` : ""}${enderecoTxt ? `<p class="lead" style="margin-top:.4rem">${esc(enderecoTxt)}</p>` : ""}</div><div>${formHtml(formsTodos.find((f) => f.slug === b.texto) || formGeral, { id: "f-pag" })}</div></div></section>`
        else if (b.tipo === "cursos") partes += `<section class="sec"><div class="c">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ""}${await grade(cursosTodos)}</div></section>`
        else if (b.tipo === "video") { const m = String(b.texto || "").match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/); if (m) partes += `<section class="sec"><div class="c"><div class="vd"><button type="button" data-id="${m[1]}" aria-label="Assistir ao vídeo"><span>▶</span></button></div></div></section>` }
        else if (b.tipo === "faq") partes += `<section class="sec"><div class="c txt">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ""}${String(b.texto || "").split("\n\n").map((q) => q.split("\n")).filter((x) => x[1]).map(([q, ...r]) => `<details class="ac"><summary>${esc(q)}</summary><div class="in">${paras(r.join("\n"))}</div></details>`).join("")}</div></section>`
    }
    await escreve(rota, pagina_html({ titulo: p.seo_titulo || `${p.titulo} | FICV`, desc: p.seo_descricao, caminho: rota, corpo: partes, og: await media(p.imagem_og_url), jsonld: [orgLd, crumb([["Início", "/"], [p.titulo, rota]])] }), { mod: p.atualizado_em, prioridade: "0.5" })
}

// Notícias
if (noticiasTodas.length) {
    await escreve("/noticias/", pagina_html({
        titulo: "Notícias | FICV", desc: "Novidades, seminários, congressos e podcast da Faculdade Internacional Cidade Viva.", caminho: "/noticias/",
        corpo: `<section class="sec"><div class="c"><nav class="mig"><a href="/">Início</a> › Notícias</nav><h1 style="margin-top:1rem">Notícias</h1><div class="grade">${(await Promise.all(noticiasTodas.map(cartaoNoticia))).join("")}</div></div></section>`,
        jsonld: [orgLd, crumb([["Início", "/"], ["Notícias", "/noticias/"]])],
    }), { prioridade: "0.6" })
    for (const n of noticiasTodas) {
        const rota = `/noticias/${n.slug}/`, im = await media(n.imagem_url)
        await escreve(rota, pagina_html({
            titulo: n.seo_titulo || `${n.titulo} | FICV`, desc: n.seo_descricao || n.resumo, caminho: rota, og: im,
            corpo: `<article class="sec"><div class="c txt"><nav class="mig"><a href="/">Início</a> › <a href="/noticias/">Notícias</a></nav><p class="sobre" style="margin-top:1.2rem">${esc(n.categoria)}${n.publicado_em ? " · " + new Date(n.publicado_em).toLocaleDateString("pt-BR") : ""}</p><h1>${esc(n.titulo)}</h1>${im ? `<img src="${esc(im)}" alt="" style="margin:1.4rem 0;border-radius:16px" width="1200" height="675">` : ""}<div style="margin-top:1rem">${paras(n.corpo)}</div></div></article>`,
            jsonld: [orgLd, crumb([["Início", "/"], ["Notícias", "/noticias/"], [n.titulo, rota]]), { "@context": "https://schema.org", "@type": "NewsArticle", headline: n.titulo, datePublished: n.publicado_em, dateModified: n.atualizado_em, image: im ? [SITE + im] : undefined, author: { "@type": "Organization", name: NOME }, publisher: { "@id": SITE + "/#org" }, mainEntityOfPage: SITE + rota }],
        }), { mod: n.atualizado_em, prioridade: "0.5" })
    }
}

// Polos: mapa interativo e uma página por polo
if (polosSite.length) {
    const comMapa = polosSite.filter((p) => p.latitude != null && p.longitude != null)
    const UF_PATH = JSON.parse(await readFile(path.join(AQUI, "uf-paths.json"), "utf8"))
    const NOME_UF = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" }
    const porUf = new Map()
    for (const p of polosSite) porUf.set(p.uf, [...(porUf.get(p.uf) || []), p])
    // estados com mais polos primeiro; empate em ordem alfabética
    const ufs = [...porUf.keys()].sort((a, b) => porUf.get(b).length - porUf.get(a).length || a.localeCompare(b))
    const cartaoUf = (u) => `<button type="button" class="uf-c" data-uf="${esc(u)}" aria-pressed="false"><svg viewBox="0 0 100 100" aria-hidden="true">${UF_PATH[u] ? `<path d="${UF_PATH[u]}"/>` : ""}</svg><span><b>${esc(u)}</b><small>${esc(NOME_UF[u] || "")}</small><em>${porUf.get(u).length} ${porUf.get(u).length === 1 ? "polo" : "polos"}</em></span></button>`
    const cartaoPolo = (p) => `<a class="cc pl-c" data-uf="${esc(p.uf)}" href="/polos/${esc(p.codigo)}/"><span class="lb">${esc(p.uf)}</span><h3>${esc(p.nome)}</h3><p>${esc(p.site_endereco || `${p.cidade}/${p.uf}`)}</p><span class="go">Ver polo →</span></a>`
    const dadosMapa = comMapa.map((p) => ({ c: p.codigo, n: p.nome, l: `${p.cidade}/${p.uf}`, u: p.uf, a: p.latitude, o: p.longitude }))
    const BR = JSON.parse(await readFile(path.join(AQUI, "br-mapa.json"), "utf8"))
    const pt = (p) => `<a href="/polos/${esc(p.codigo)}/" class="br-pt" data-uf="${esc(p.uf)}" data-n="${esc(p.nome)}" data-l="${esc(p.cidade)}/${esc(p.uf)}" aria-label="${esc(p.nome)}"><circle cx="${((p.longitude - BR.minLon) * BR.k).toFixed(1)}" cy="${((BR.maxLat - p.latitude) * BR.k).toFixed(1)}" r="9"/></a>`
    const mapaSvg = `<svg viewBox="0 0 ${BR.w} ${BR.h}" role="img" aria-label="Mapa do Brasil com os polos da FICV">${Object.entries(BR.paths).map(([u, d]) => `<path d="${d}" class="br-uf${porUf.has(u) ? " tem" : ""}" data-uf="${u}"${porUf.has(u) ? ` tabindex="0" role="button" aria-label="${esc(NOME_UF[u] || u)}"` : ""}/>`).join("")}${comMapa.map(pt).join("")}</svg>`
    const scriptMapa = `<script>(function(){var el=document.getElementById("mapa");if(!el)return;var tip=el.querySelector(".br-tip");function mostra(a){var r=el.getBoundingClientRect(),b=a.getBoundingClientRect();tip.innerHTML="<b></b><span></span><em>Ver polo →</em>";tip.querySelector("b").textContent=a.getAttribute("data-n");tip.querySelector("span").textContent=a.getAttribute("data-l");tip.href=a.getAttribute("href");clearTimeout(T);tip.hidden=false;var x=b.left+b.width/2-r.left,y=b.top-r.top;var w=tip.offsetWidth;x=Math.max(w/2+4,Math.min(r.width-w/2-4,x));tip.style.left=x+"px";tip.style.top=y+"px"}var T;function some(){clearTimeout(T);T=setTimeout(function(){tip.hidden=true},180)}tip.addEventListener("mouseenter",function(){clearTimeout(T)});tip.addEventListener("mouseleave",some);el.querySelectorAll(".br-pt").forEach(function(a){a.addEventListener("mouseenter",function(){mostra(a)});a.addEventListener("focus",function(){mostra(a)});a.addEventListener("mouseleave",some);a.addEventListener("blur",some)});window.polosMapa=function(u){el.querySelectorAll(".br-uf").forEach(function(p){p.classList.toggle("on",!!u&&p.getAttribute("data-uf")===u)})};el.querySelectorAll(".br-uf.tem").forEach(function(p){function go(){var c=document.querySelector('.uf-c[data-uf="'+p.getAttribute("data-uf")+'"]');if(c)c.click()}p.addEventListener("click",go);p.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();go()}})});if(window.__ufSel)window.polosMapa(window.__ufSel==="*"?"":window.__ufSel)})()</script>`
    const lead = `A FICV está presente em ${ufs.length} ${ufs.length === 1 ? "estado" : "estados"}: encontre o polo mais perto de você, conheça o endereço e matricule-se.`
    await escreve("/polos/", pagina_html({
        titulo: "Polos da FICV: encontre o mais perto de você", desc: lead, caminho: "/polos/",
        corpo: `<section class="sec"><div class="c"><nav class="mig" aria-label="Você está em"><a href="/">Início</a> › Polos</nav><h1 style="margin-top:1rem">Nossos polos</h1><p class="lead">${esc(lead)}</p>
${comMapa.length ? `<div id="mapa" class="mapa">${mapaSvg}<a class="br-tip" hidden></a></div>` : ""}
<div class="uf-bar"><label for="uf-sel">Filtrar por estado</label><select id="uf-sel"><option value="">Escolha um estado</option><option value="*">Todos os estados (${polosSite.length} ${polosSite.length === 1 ? "polo" : "polos"})</option>${ufs.map((u) => `<option value="${esc(u)}">${esc(NOME_UF[u] || u)} (${u}) · ${porUf.get(u).length}</option>`).join("")}</select></div>
<div class="uf-g">${ufs.map(cartaoUf).join("")}</div>
${ufs.map((u) => `<h2 class="pl-h" data-uf="${esc(u)}">${esc(NOME_UF[u] || u)} <small>(${esc(u)})</small></h2><div class="grade" data-uf="${esc(u)}">${porUf.get(u).map(cartaoPolo).join("")}</div>`).join("")}<p id="uf-vazio" hidden>Nenhum polo neste estado.</p></div></section>${comMapa.length ? scriptMapa : ""}<script>(function(){var sel=document.getElementById("uf-sel");if(!sel)return;var cs=document.querySelectorAll(".uf-c");function f(u,rola){sel.value=u;window.__ufSel=u;document.querySelectorAll("[data-uf].grade,[data-uf].pl-h").forEach(function(e){e.classList.toggle("on",!!u&&(u==="*"||e.getAttribute("data-uf")===u))});cs.forEach(function(c){c.setAttribute("aria-pressed",String(!!u&&c.getAttribute("data-uf")===u))});if(window.polosMapa)window.polosMapa(u==="*"?"":u);if(rola&&u&&u!=="*"){var t=document.querySelector('h2.pl-h[data-uf="'+u+'"]');if(t)t.scrollIntoView({behavior:"smooth",block:"start"})}}sel.addEventListener("change",function(){f(sel.value,true)});f("",false);cs.forEach(function(c){c.addEventListener("click",function(){var u=c.getAttribute("data-uf");f(c.getAttribute("aria-pressed")==="true"?"":u,true)})})})()</script>`,
        jsonld: [orgLd, crumb([["Início", "/"], ["Polos", "/polos/"]]), { "@context": "https://schema.org", "@type": "ItemList", itemListElement: polosSite.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/polos/${p.codigo}/`, name: p.nome })) }],
    }), { prioridade: "0.7" })

    for (const p of polosSite) {
        const rota = `/polos/${p.codigo}/`
        const tel = String(p.site_telefone || "").replace(/\D/g, "")
        const wa = String(p.site_whatsapp || "").replace(/\D/g, "")
        const mapaUrl = p.latitude != null && p.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.site_endereco || ""} ${p.cidade} ${p.uf}`.trim())}`
        const linhas = [
            p.site_endereco ? `<li><b>Endereço</b><span>${esc(p.site_endereco)}<br>${esc(p.cidade)}/${esc(p.uf)} · <a href="${esc(mapaUrl)}" rel="noopener">Ver no mapa</a></span></li>` : `<li><b>Cidade</b><span>${esc(p.cidade)}/${esc(p.uf)} · <a href="${esc(mapaUrl)}" rel="noopener">Ver no mapa</a></span></li>`,
            p.site_horario ? `<li><b>Atendimento</b><span>${esc(p.site_horario)}</span></li>` : "",
            tel ? `<li><b>Telefone</b><span><a href="tel:+55${tel.replace(/^55/, "")}">${esc(p.site_telefone)}</a></span></li>` : "",
            wa ? `<li><b>WhatsApp</b><span><a href="https://wa.me/${wa.startsWith("55") ? wa : "55" + wa}" rel="noopener">${esc(p.site_whatsapp)}</a></span></li>` : "",
            p.site_email ? `<li><b>E-mail</b><span><a href="mailto:${esc(p.site_email)}">${esc(p.site_email)}</a></span></li>` : "",
        ].join("")
        const cursosPolo = p.site_cursos?.length ? cursosTodos.filter((c) => p.site_cursos.includes(c.slug)) : cursosTodos
        const niveisPolo = ["graduacao", "pos", "livre"].filter((n) => cursosPolo.some((c) => c.nivel === n))
        const chips = niveisPolo.length > 1 ? `<nav class="filtros pl-nv" aria-label="Filtrar por nível"><button type="button" data-n="" aria-pressed="true">Todos</button>${niveisPolo.map((n) => `<button type="button" data-n="${n}" aria-pressed="false">${esc(NIVEL[n])}</button>`).join("")}</nav>` : ""
        const botoesPolo = [
            wa ? `<a class="bt p g" href="https://wa.me/${wa.startsWith("55") ? wa : "55" + wa}?text=${encodeURIComponent("Olá! Quero saber mais sobre os cursos do " + p.nome)}" rel="noopener">Falar no WhatsApp</a>` : "",
            tel ? `<a class="bt ${wa ? "s" : "p"} g" href="tel:+55${tel.replace(/^55/, "")}">Ligar para o polo</a>` : "",
            p.site_email ? `<a class="bt s g" href="mailto:${esc(p.site_email)}">Enviar e-mail</a>` : "",
        ].join("")
        const fatosPolo = [["Cidade", `${p.cidade}/${p.uf}`], p.site_endereco && ["Endereço", p.site_endereco], p.site_horario && ["Atendimento", p.site_horario]].filter(Boolean)
        const capa = await media(p.site_capa_path, "polo-materiais")
        await escreve(rota, pagina_html({
            titulo: `${p.nome}: endereço, contato e cursos | FICV`, desc: p.site_descricao || `Conheça o ${p.nome} da Faculdade Internacional Cidade Viva: endereço, contato e cursos de graduação e pós-graduação.`, caminho: rota, og: capa || undefined,
            corpo: `<div class="pl-hero${capa ? " com-capa" : ""}">${capa ? `<img class="pl-bg" src="${esc(capa)}" alt="" width="1920" height="720" fetchpriority="high">` : ""}<div class="c"><nav class="mig" aria-label="Você está em"><a href="/">Início</a> › <a href="/polos/">Polos</a> › ${esc(p.nome)}</nav>
<div class="ch"><div><p class="sobre">Polo · ${esc(p.cidade)}/${esc(p.uf)}</p><h1>${esc(p.nome)}</h1><p class="lead">${esc(p.site_descricao || `Faculdade Internacional Cidade Viva em ${p.cidade}/${p.uf}. Estude perto de casa, com a mesma qualidade acadêmica e cosmovisão cristã.`)}</p>
<div class="fatos">${fatosPolo.map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`).join("")}</div>
${p.site_endereco ? `<ul class="pl-info"><li><b>Endereço</b><span>${esc(p.site_endereco)}</span></li></ul>` : ""}</div>
<aside class="preco" aria-label="Contato do polo"><div class="v" style="font-size:1.4rem">Fale com o polo</div><small>${esc(p.site_horario || "Tire suas dúvidas e faça sua matrícula.")}</small>${botoesPolo}</aside></div></div></div>
<div class="selo-ponte"><div class="c">${seloMec()}</div></div>
<section class="sec"><div class="c"><p class="sobre">Matrícula neste polo</p><h2>Cursos disponíveis no ${esc(p.nome)}</h2><p class="lead">A matrícula feita por esta página fica registrada no polo ${esc(p.cidade)}.</p>${chips}${cursosPolo.length ? await grade(cursosPolo, p.codigo) : `<p class="lead">Em breve novos cursos.</p>`}</div></section>
<script>(function(){var b=document.querySelectorAll(".pl-nv button");b.forEach(function(x){x.addEventListener("click",function(){var n=x.getAttribute("data-n");b.forEach(function(y){y.setAttribute("aria-pressed",String(y===x))});document.querySelectorAll(".grade .cp").forEach(function(c){c.hidden=!!n&&c.getAttribute("data-nivel")!==n})})})})()</script>`,
            jsonld: [orgLd, crumb([["Início", "/"], ["Polos", "/polos/"], [p.nome, rota]]), { "@context": "https://schema.org", "@type": "EducationalOrganization", name: `${NOME} - ${p.nome}`, url: SITE + rota, parentOrganization: { "@id": SITE + "/#org" },
                address: { "@type": "PostalAddress", streetAddress: p.site_endereco || undefined, addressLocality: p.cidade, addressRegion: p.uf, addressCountry: "BR" },
                ...(p.latitude != null && p.longitude != null ? { geo: { "@type": "GeoCoordinates", latitude: Number(p.latitude), longitude: Number(p.longitude) } } : {}),
                telephone: p.site_telefone || undefined, email: p.site_email || undefined }],
        }), { prioridade: "0.6" })
    }
}

// Redirecionamentos das rotas do site antigo (no domínio final, o ideal é 301 no servidor)
const ANTIGAS = [["/cursos/graduacao", "/graduacao/"], ["/cursos/pos-graduacao", "/pos-graduacao/"], ["/cursos/cursos-livres", "/cursos-livres/"], ["/cursos/ead", "/graduacao/"], ["/novidades", noticiasTodas.length ? "/noticias/" : "/"], ["/estrutura", "/quem-somos/"], ["/manuais", "/"], ["/contato", "/contato/"], ["/quem-somos", "/quem-somos/"], ["/npj", "/npj/"], ["/politica-de-privacidade", "/politica-de-privacidade/"]]
for (const [de, para] of ANTIGAS) {
    if (de.replace(/\/$/, "") === para.replace(/\/$/, "")) continue
    if (arquivos.includes(de + "/index.html") || arquivos.includes(de + ".html")) continue
    await escreve(de + "/", `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Redirecionando…</title><link rel="canonical" href="${esc(SITE + para)}"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(para)}"><p><a href="${esc(para)}">Continuar</a></p>`, { sitemap: false })
}

// 404
await writeFile(path.join(OUT, "404.html"), pagina_html({ titulo: "Página não encontrada | FICV", desc: "", caminho: "/404", noindex: true, corpo: `<section class="nf"><div class="c"><p class="sobre">Erro 404</p><h1>Página não encontrada</h1><p class="lead" style="margin-inline:auto">O endereço pode ter mudado. Veja nossos cursos ou volte ao início.</p><p style="margin-top:1.6rem"><a class="bt p" href="/cursos/">Ver cursos</a> <a class="bt s" href="/">Início</a></p></div></section>` }))

// sitemap, robots, llms
const ult = (d) => (d ? new Date(d).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10))
await writeFile(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${URLS.map(([u, m, p]) => `<url><loc>${esc(SITE + u)}</loc><lastmod>${ult(m)}</lastmod><priority>${p}</priority></url>`).join("\n")}\n</urlset>\n`)
const bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"]
await writeFile(path.join(OUT, "robots.txt"), NOINDEX ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /\n`).join("\n")}\nSitemap: ${SITE}/sitemap.xml\n`)
const llms = [`# ${NOME}`, ``, `> ${cfg.descricao || "Faculdade em João Pessoa/PB com graduação, pós-graduação e cursos livres, com cosmovisão cristã."}`, ``,
    `Mantida pela Fundação Cidade Viva. ${enderecoTxt ? "Endereço: " + enderecoTxt + "." : ""} ${cfg.telefone ? "Telefone: " + cfg.telefone + "." : ""}`, ``,
    ...["graduacao", "pos", "livre"].filter((n) => cursosTodos.some((c) => c.nivel === n)).flatMap((n) => [`## ${NIVEL[n]}`, ...cursosTodos.filter((c) => c.nivel === n).map((c) => `- [${c.nome}](${SITE}/cursos/${c.slug}.md): ${corta(c.resumo, 140)}`), ``]),
    ...(polosSite.length ? [`## Polos`, ...polosSite.map((p) => `- [${p.nome}](${SITE}/polos/${p.codigo}/): ${p.site_endereco || p.cidade + "/" + p.uf}`), ``] : []),
    `## Institucional`, ...paginasTodas.filter((p) => p.slug).map((p) => `- [${p.titulo}](${SITE}/${p.slug}/)`), ``].join("\n")
await writeFile(path.join(OUT, "llms.txt"), llms)

console.log(`ok: ${arquivos.length} páginas, ${mdCursos.length} cursos, ${midias.size} imagens, VER ${VER} → ${OUT}`)
