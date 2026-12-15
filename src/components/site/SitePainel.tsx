// Menu "Site": gestão do conteúdo do site institucional (ficv.edu.br novo). Cada aba é uma tabela site_*;
// o site público é estático e é gerado a partir delas.
import { useCallback, useEffect, useState } from "react"
import { BookOpen, CheckCircle2, Globe, Loader2, Rocket, XCircle, Home, Images, Layers, Megaphone, Newspaper, Settings, Users } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { withTimeout } from "@/utils/withTimeout"
import { CrudSite, SELO_PUB, SELO_RASC, type Campo, type Tabela } from "./CrudSite"

const STATUS: [string, string][] = [["rascunho", "Rascunho (não aparece no site)"], ["publicado", "Publicado"]]
const seo = (): Campo[] => [
    { k: "seo_titulo", tipo: "texto", rotulo: "Título no Google", ajuda: "até ~60 letras; vazio = usa o nome" },
    { k: "seo_descricao", tipo: "area", rotulo: "Descrição no Google", ajuda: "até ~155 letras", largo: true },
]
const dinheiro = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }))
const noAr = (l: any) => {
    const t = Date.now()
    if (!l.ativo) return { rotulo: "Pausado", classe: "bg-[var(--bg-card-hover)] text-[var(--text-muted)]" }
    if (l.inicio_em && new Date(l.inicio_em).getTime() > t) return { rotulo: "Agendado", classe: "bg-amber-100 text-amber-900" }
    if (l.fim_em && new Date(l.fim_em).getTime() <= t) return { rotulo: "Encerrado", classe: "bg-red-100 text-red-900" }
    return { rotulo: "No ar", classe: SELO_PUB.classe }
}
const selo = (l: any) => (l.status === "publicado" ? SELO_PUB : SELO_RASC)
const NIVEIS: [string, string][] = [["graduacao", "Graduação"], ["pos", "Pós-graduação"], ["livre", "Curso livre"], ["extensao", "Extensão"]]
const MODAL: [string, string][] = [["presencial", "Presencial"], ["ead", "EAD"], ["hibrido", "Híbrido"]]

const CURSOS: Tabela = {
    tabela: "site_cursos", titulo: "Cursos", singular: "Curso", ordenar: true,
    descricao: "Cada curso publicado ganha a própria página, entra nas listas e no mapa do site (Google). O botão de matrícula leva ao checkout da oferta ligada.",
    novo: () => ({ slug: "", nome: "", nivel: "pos", modalidade: "ead", status: "rascunho", diferenciais: [], matriz: [], professores: [], faq: [], destaque: false }),
    resumo: (l) => ({ titulo: l.nome, sub: [NIVEIS.find((n) => n[0] === l.nivel)?.[1], MODAL.find((n) => n[0] === l.modalidade)?.[1], l.duracao_meses && `${l.duracao_meses} meses`, l.valor_parcela && `${l.num_parcelas ?? ""}x ${dinheiro(l.valor_parcela)}`].filter(Boolean).join(" · "), imagem: l.imagem_url, selo: selo(l) }),
    campos: [
        { k: "nome", tipo: "texto", rotulo: "Nome do curso", largo: true },
        { k: "slug", tipo: "slug", rotulo: "Endereço", de: "nome", ajuda: "ficv.edu.br/cursos/…" },
        { k: "status", tipo: "select", rotulo: "Situação", opcoes: STATUS },
        { k: "nivel", tipo: "select", rotulo: "Nível", opcoes: NIVEIS },
        { k: "modalidade", tipo: "select", rotulo: "Modalidade", opcoes: MODAL },
        { k: "imagem_url", tipo: "imagem", rotulo: "Imagem de capa" },
        { k: "resumo", tipo: "area", rotulo: "Resumo", ajuda: "2 frases: aparece no cartão e no Google", largo: true },
        { k: "descricao", tipo: "area", rotulo: "Apresentação do curso", ajuda: "texto corrido; linha em branco separa parágrafos", largo: true },
        { k: "duracao_meses", tipo: "numero", rotulo: "Duração (meses)" },
        { k: "carga_horaria", tipo: "numero", rotulo: "Carga horária (horas)" },
        { k: "num_disciplinas", tipo: "numero", rotulo: "Disciplinas" },
        { k: "inicio_texto", tipo: "texto", rotulo: "Início", ajuda: "ex.: Fevereiro/2027" },
        { k: "num_parcelas", tipo: "numero", rotulo: "Parcelas" },
        { k: "valor_parcela", tipo: "dinheiro", rotulo: "Valor da parcela (R$)" },
        { k: "valor_total", tipo: "dinheiro", rotulo: "Valor total (R$)", ajuda: "opcional" },
        { k: "texto_preco", tipo: "texto", rotulo: "Observação do preço", ajuda: "ex.: bolsa para os primeiros inscritos" },
        { k: "coordenacao", tipo: "texto", rotulo: "Coordenação" },
        { k: "publico_alvo", tipo: "area", rotulo: "Para quem é" },
        { k: "diferenciais", tipo: "lista", rotulo: "Diferenciais", sub: [{ k: "titulo", tipo: "texto", rotulo: "Título" }, { k: "texto", tipo: "area", rotulo: "Texto" }] },
        { k: "matriz", tipo: "lista", rotulo: "Matriz curricular", sub: [{ k: "eixo", tipo: "texto", rotulo: "Eixo ou período" }, { k: "disciplinas", tipo: "texto-lista", rotulo: "Disciplinas (uma por linha)" }] },
        { k: "professores", tipo: "multi", rotulo: "Professores do curso", opcoesRemotas: { tabela: "site_professores", valor: "id", rotulo: "nome" } },
        { k: "faq", tipo: "lista", rotulo: "Perguntas frequentes", ajuda: "ajudam no Google e nas respostas das IAs", sub: [{ k: "pergunta", tipo: "texto", rotulo: "Pergunta" }, { k: "resposta", tipo: "area", rotulo: "Resposta" }] },
        { k: "video_url", tipo: "texto", rotulo: "Vídeo (link do YouTube)" },
        { k: "mat_oferta_slug", tipo: "texto", rotulo: "Oferta de matrícula", ajuda: "código da oferta em Acadêmico > Matrícula" },
        { k: "programa_curso", tipo: "select", rotulo: "Curso no Acadêmico", ajuda: "ao salvar o cadastro mais recente desse curso no Acadêmico, o sistema pergunta se quer atualizar esta página (parcelas, valor, coordenação)", opcoesRemotas: { tabela: "ac_cursos_lista", valor: "chave", rotulo: "nome", texto: true } },
        { k: "course_id", tipo: "select", rotulo: "Curso no Kanban", ajuda: "o lead do formulário já nasce com este curso", opcoesRemotas: { tabela: "courses", valor: "id", rotulo: "name" } },
        { k: "destaque", tipo: "bool", rotulo: "Destacar na página inicial" },
        ...seo(),
    ],
}

const PROFESSORES: Tabela = {
    tabela: "site_professores", titulo: "Professores", singular: "Professor", ordenar: true,
    descricao: "Cadastre uma vez e use em vários cursos.",
    novo: () => ({ nome: "", titulacao: "", mini_bio: "", ativo: true }),
    resumo: (l) => ({ titulo: `${l.titulacao ? l.titulacao + " " : ""}${l.nome}`, sub: l.mini_bio?.slice(0, 120), imagem: l.foto_url ?? null }),
    campos: [
        { k: "nome", tipo: "texto", rotulo: "Nome" },
        { k: "titulacao", tipo: "texto", rotulo: "Titulação", ajuda: "Dr., Dra., Ms., Esp." },
        { k: "foto_url", tipo: "imagem", rotulo: "Foto" },
        { k: "mini_bio", tipo: "area", rotulo: "Mini currículo" },
        { k: "ativo", tipo: "bool", rotulo: "Aparece no site" },
    ],
}

const PAGINAS: Tabela = {
    tabela: "site_paginas", titulo: "Páginas", singular: "Página", orderBy: { coluna: "atualizado_em" },
    descricao: "Páginas institucionais (Quem somos, Estrutura, NPJ, Política de privacidade…) e páginas novas de campanha. O conteúdo é montado em blocos.",
    novo: () => ({ slug: "", titulo: "", blocos: [], status: "rascunho", no_menu: false }),
    resumo: (l) => ({ titulo: l.titulo, sub: `/${l.slug}`, selo: selo(l) }),
    campos: [
        { k: "titulo", tipo: "texto", rotulo: "Título da página", largo: true },
        { k: "slug", tipo: "slug", rotulo: "Endereço", de: "titulo", ajuda: "ex.: quem-somos (vazio só na página inicial)" },
        { k: "status", tipo: "select", rotulo: "Situação", opcoes: STATUS },
        { k: "blocos", tipo: "lista", rotulo: "Blocos da página", sub: [
            { k: "tipo", tipo: "select", rotulo: "Tipo de bloco", opcoes: [["titulo", "Título grande (topo)"], ["texto", "Texto"], ["destaques", "Destaques em cartões"], ["cursos", "Lista de cursos"], ["noticias", "Últimas notícias"], ["formulario", "Formulário de contato"], ["video", "Vídeo"], ["faq", "Perguntas frequentes"]] },
            { k: "titulo", tipo: "texto", rotulo: "Título do bloco" },
            { k: "texto", tipo: "area", rotulo: "Texto / link do vídeo / código do formulário" },
            { k: "imagem", tipo: "imagem", rotulo: "Imagem (opcional)" },
        ] },
        { k: "no_menu", tipo: "bool", rotulo: "Mostrar no menu" },
        { k: "imagem_og_url", tipo: "imagem", rotulo: "Imagem ao compartilhar" },
        ...seo(),
    ],
}

const NOTICIAS: Tabela = {
    tabela: "site_noticias", titulo: "Notícias", singular: "Notícia", orderBy: { coluna: "criado_em" },
    descricao: "Novidades, seminários, congressos e podcast. A data de publicação é preenchida ao publicar.",
    novo: () => ({ slug: "", titulo: "", categoria: "novidades", status: "rascunho" }),
    resumo: (l) => ({ titulo: l.titulo, sub: `${l.categoria}${l.publicado_em ? " · " + new Date(l.publicado_em).toLocaleDateString("pt-BR") : ""}`, imagem: l.imagem_url ?? null, selo: selo(l) }),
    campos: [
        { k: "titulo", tipo: "texto", rotulo: "Título", largo: true },
        { k: "slug", tipo: "slug", rotulo: "Endereço", de: "titulo" },
        { k: "categoria", tipo: "select", rotulo: "Categoria", opcoes: [["novidades", "Novidades"], ["seminarios", "Seminários"], ["congressos", "Congressos"], ["podcast", "Podcast"]] },
        { k: "status", tipo: "select", rotulo: "Situação", opcoes: STATUS },
        { k: "imagem_url", tipo: "imagem", rotulo: "Imagem" },
        { k: "resumo", tipo: "area", rotulo: "Resumo" },
        { k: "corpo", tipo: "area", rotulo: "Texto da notícia" },
        ...seo(),
    ],
}

const BANNERS: Tabela = {
    tabela: "site_banners", titulo: "Banners", singular: "Banner", ordenar: true,
    descricao: "Faixas do topo do site. Suba a arte para computador (1920 × 700) e, se quiser, uma própria para celular (900 × 1100). Sem a do celular, usa a do computador.",
    novo: () => ({ titulo: "", posicao: "home", ativo: true }),
    resumo: (l) => ({ titulo: l.titulo, sub: `${l.link_url ?? "sem link"}${l.fim_em ? " · até " + new Date(l.fim_em).toLocaleDateString("pt-BR") : ""}`, imagem: l.imagem_desktop ?? l.imagem_mobile, selo: noAr(l) }),
    campos: [
        { k: "titulo", tipo: "texto", rotulo: "Título (descreve a imagem)", largo: true },
        { k: "posicao", tipo: "select", rotulo: "Onde aparece", opcoes: [["home", "Página inicial"], ["cursos", "Páginas de cursos"], ["noticias", "Notícias"]] },
        { k: "link_url", tipo: "texto", rotulo: "Link ao clicar", ajuda: "começa com https:// ou /" },
        { k: "imagem_desktop", tipo: "imagem", rotulo: "Arte do computador" },
        { k: "imagem_mobile", tipo: "imagem", rotulo: "Arte do celular" },
        { k: "inicio_em", tipo: "data", rotulo: "Começa em" },
        { k: "fim_em", tipo: "data", rotulo: "Termina em" },
        { k: "ativo", tipo: "bool", rotulo: "Ativo" },
    ],
}

const POPUPS: Tabela = {
    tabela: "site_popups", titulo: "Popups", singular: "Popup",
    descricao: "Janela, barra ou aviso no canto. Fica desligado até você ativar. Depois de fechado, só volta após o número de dias escolhido.",
    novo: () => ({ nome: "", tipo: "modal", gatilho: "tempo", atraso_seg: 8, frequencia_dias: 3, ativo: false, paginas: [] }),
    resumo: (l) => ({ titulo: l.nome, sub: `${l.tipo} · ${l.gatilho === "tempo" ? `após ${l.atraso_seg}s` : l.gatilho === "saida" ? "ao sair" : "ao rolar"}`, imagem: l.imagem_url ?? null, selo: noAr(l) }),
    campos: [
        { k: "nome", tipo: "texto", rotulo: "Nome (só para a equipe)", largo: true },
        { k: "tipo", tipo: "select", rotulo: "Formato", opcoes: [["modal", "Janela no centro"], ["barra", "Barra no topo"], ["canto", "Aviso no canto"]] },
        { k: "gatilho", tipo: "select", rotulo: "Quando aparece", opcoes: [["tempo", "Depois de alguns segundos"], ["rolagem", "Ao rolar a página"], ["saida", "Ao tentar sair (computador)"]] },
        { k: "atraso_seg", tipo: "numero", rotulo: "Segundos de espera" },
        { k: "frequencia_dias", tipo: "numero", rotulo: "Reaparece após (dias)" },
        { k: "titulo", tipo: "texto", rotulo: "Título" },
        { k: "texto", tipo: "area", rotulo: "Texto" },
        { k: "imagem_url", tipo: "imagem", rotulo: "Imagem" },
        { k: "botao_texto", tipo: "texto", rotulo: "Texto do botão" },
        { k: "botao_url", tipo: "texto", rotulo: "Link do botão", ajuda: "https://, / ou #" },
        { k: "paginas", tipo: "tags", rotulo: "Só nestas páginas", ajuda: "ex.: /cursos/, /contato; vazio = todas" },
        { k: "inicio_em", tipo: "data", rotulo: "Começa em" },
        { k: "fim_em", tipo: "data", rotulo: "Termina em" },
        { k: "ativo", tipo: "bool", rotulo: "Ativo" },
    ],
}

const CONFIG: Tabela = {
    tabela: "site_config", titulo: "Configurações do site", singular: "Configuração", unico: true,
    descricao: "Dados que aparecem em todo o site: contato, redes, endereço, menu e códigos de medição.",
    novo: () => ({}),
    resumo: () => ({ titulo: "Configurações" }),
    campos: [
        { k: "nome", tipo: "texto", rotulo: "Nome da instituição", largo: true },
        { k: "descricao", tipo: "area", rotulo: "Descrição padrão (Google)" },
        { k: "logo_url", tipo: "imagem", rotulo: "Logo" },
        { k: "og_imagem_url", tipo: "imagem", rotulo: "Imagem ao compartilhar" },
        { k: "telefone", tipo: "texto", rotulo: "Telefone" },
        { k: "whatsapp", tipo: "texto", rotulo: "WhatsApp (com DDD)" },
        { k: "email", tipo: "texto", rotulo: "E-mail" },
        { k: "emec_url", tipo: "texto", rotulo: "Link do e-MEC" },
    ],
}

const HOME: Tabela = {
    tabela: "site_config", titulo: "Página inicial (Home)", singular: "Home", unico: true,
    descricao: "Topo da página inicial: vídeo de fundo e textos. Depois de salvar, clique em Publicar site.",
    novo: () => ({}),
    resumo: () => ({ titulo: "Home" }),
    campos: [
        { k: "hero_video_url", tipo: "texto", rotulo: "Vídeo de fundo do topo (link)", ajuda: "link direto de um arquivo .mp4 ou .webm (sem som, em loop). Vazio = fundo azul", largo: true },
        { k: "hero_video_poster_url", tipo: "imagem", rotulo: "Imagem enquanto o vídeo carrega" },
        { k: "hero_sobre", tipo: "texto", rotulo: "Linha acima do título", largo: true },
        { k: "hero_titulo", tipo: "texto", rotulo: "Título do topo", ajuda: "use *asteriscos* na palavra que fica em dourado", largo: true },
        { k: "hero_texto", tipo: "area", rotulo: "Texto abaixo do título" },
    ],
}


const ABAS = [
    { id: "home", rotulo: "Home", icone: Home, def: HOME },
    { id: "cursos", rotulo: "Cursos", icone: BookOpen, def: CURSOS },
    { id: "paginas", rotulo: "Páginas", icone: Layers, def: PAGINAS },
    { id: "banners", rotulo: "Banners", icone: Images, def: BANNERS },
    { id: "popups", rotulo: "Popups", icone: Megaphone, def: POPUPS },
    { id: "noticias", rotulo: "Notícias", icone: Newspaper, def: NOTICIAS },
    { id: "professores", rotulo: "Professores", icone: Users, def: PROFESSORES },
    { id: "config", rotulo: "Configurações", icone: Settings, def: CONFIG },
]


type Publicacao = { id: number; status: "pendente" | "gerando" | "ok" | "erro"; pedido_em: string; concluido_em: string | null; paginas: number | null; mensagem: string | null }

function PublicarSite() {
    const [ult, setUlt] = useState<Publicacao | null>(null)
    const [erro, setErro] = useState("")
    const [enviando, setEnviando] = useState(false)
    const ler = useCallback(async () => {
        const { data } = await withTimeout(supabase.from("site_publicacoes").select("id,status,pedido_em,concluido_em,paginas,mensagem").order("id", { ascending: false }).limit(1), 15000)
        setUlt(((data as Publicacao[] | null) ?? [])[0] ?? null)
    }, [])
    useEffect(() => { ler().catch(() => {}) }, [ler])
    const ocupado = enviando || ult?.status === "pendente" || ult?.status === "gerando"
    useEffect(() => {
        if (!ocupado) return
        const t = setInterval(() => { ler().catch(() => {}) }, 4000)
        return () => clearInterval(t)
    }, [ocupado, ler])
    const publicar = async () => {
        setErro(""); setEnviando(true)
        try {
            await supabase.auth.getSession()
            const { error } = await withTimeout(supabase.rpc("site_publicar"), 15000)
            if (error) throw error
            await ler()
        } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível pedir a publicação.") }
        setEnviando(false)
    }
    const hora = (d: string | null) => d ? new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""
    return (
        <div className="flex flex-col items-start gap-2 sm:items-end">
            <button type="button" onClick={publicar} disabled={ocupado}
                className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-black transition-all hover:opacity-90 disabled:opacity-60">
                {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                {ocupado ? "Publicando…" : "Publicar site"}
            </button>
            <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                {erro ? <><XCircle className="h-3.5 w-3.5 text-red-400" />{erro}</>
                    : !ult ? "O site só muda depois de publicar."
                    : ult.status === "ok" ? <><CheckCircle2 className="h-3.5 w-3.5 text-green-400" />Publicado em {hora(ult.concluido_em)} · {ult.paginas} páginas</>
                    : ult.status === "erro" ? <><XCircle className="h-3.5 w-3.5 text-red-400" />Falhou em {hora(ult.concluido_em)}: {ult.mensagem?.slice(-160)}</>
                    : "Na fila, leva cerca de 1 minuto."}
            </p>
        </div>
    )
}

export function SitePainel() {
    const [aba, setAba] = useState("home")
    const atual = ABAS.find((a) => a.id === aba)!
    return (
        <div className="space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <div className="mb-2 flex items-center gap-2 text-primary">
                        <Globe size={14} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Site institucional</span>
                    </div>
                    <h2 className="text-3xl font-bold tracking-tight text-[var(--text-main)]">Site</h2>
                </div>
                <PublicarSite />
            </div>
            <div className="flex flex-wrap gap-2">
                {ABAS.map((a) => (
                    <button key={a.id} type="button" onClick={() => setAba(a.id)}
                        className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-all ${aba === a.id ? "bg-primary/10 font-bold text-primary" : "text-[var(--text-muted)] hover:bg-white/5"}`}>
                        <a.icone className="h-4 w-4" />{a.rotulo}
                    </button>
                ))}
            </div>
            <CrudSite key={atual.id} def={atual.def} />
        </div>
    )
}
