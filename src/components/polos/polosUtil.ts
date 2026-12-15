export type Base = "contrato" | "mensalidades" | "matricula"
export interface Polo {
    id: string; codigo: string; token: string; nome: string; empresa: "faculdade" | "escola"
    responsavel: string | null; email: string | null; telefone: string | null; documento: string | null
    cep: string | null; endereco: string | null; cidade: string | null; uf: string | null
    ativo: boolean; comissao_tipo: "percentual" | "fixo"; comissao_valor: number; comissao_base: Base; repasse_dias: number; meta_mensal: number | null
    pix_chave: string | null; banco: string | null; agencia: string | null; conta: string | null
    fornecedor_id: number | null; observacoes: string | null
    publicar_site: boolean; site_capa_path: string | null; site_cursos: string[] | null; latitude: number | null; longitude: number | null
    site_endereco: string | null; site_telefone: string | null; site_whatsapp: string | null; site_email: string | null; site_horario: string | null; site_descricao: string | null
    supervisor_id: string | null; comissao_mensalidade_pct: number
}
export interface Regra { id?: number; curso_chave: string | null; nivel: "graduacao" | "pos" | "livre" | null; tipo: "percentual" | "fixo"; valor: number; base: Base }
export interface Comissao {
    id: string; polo_id: string; matricula_id: string; curso: string | null; aluno_nome: string | null; nivel: string | null
    base_tipo: Base; base_valor: number; regra_tipo: "percentual" | "fixo"; regra_valor: number; valor_calculado: number; valor: number
    tipo?: "matricula" | "mensalidade"; parcela_numero?: number; divisao?: "indicacao" | "estudo" | null
    status: "a_conferir" | "aprovada" | "rejeitada" | "paga" | "cancelada"; motivo: string | null; conferido_em: string | null
    pagar_id: number | null; pago_em: string | null; criado_em: string
    polo?: { nome: string } | null; mat?: { numero: number; pago_em: string | null; forma_pagamento: string | null } | null
}
export interface Material {
    id: string; titulo: string; descricao: string | null; categoria: string; pasta: string | null; tipo: "arquivo" | "link"
    arquivo_path: string | null; miniatura_path: string | null; nome_arquivo: string | null; mime: string | null; tamanho: number | null; url: string | null
    curso_chave: string | null; polo_id: string | null; inicio: string | null; fim: string | null
    ativo: boolean; destaque: boolean; ordem: number; downloads: number; criado_em: string
}

export interface Supervisor { id: string; nome: string; email: string | null; whatsapp: string | null; foto: string | null; ativo: boolean }

export const BASES: [Base, string][] = [["contrato", "Contrato todo (mensalidades + matrícula)"], ["mensalidades", "Só as mensalidades"], ["matricula", "Só a matrícula"]]
export const CATEGORIAS: [string, string][] = [["geral", "Material geral"], ["campanha", "Campanha ativa"], ["institucional", "Institucional"], ["curso", "Material de curso"], ["redes", "Redes sociais"], ["documento", "Documento / modelo"], ["treinamento", "Treinamento"]]
export const NIVEIS: [string, string][] = [["graduacao", "Graduação"], ["pos", "Pós-graduação"], ["livre", "Curso livre"]]
export const STATUS_COM: Record<string, { nome: string; classe: string }> = {
    a_conferir: { nome: "A conferir", classe: "bg-amber-500/15 text-amber-600" },
    aprovada: { nome: "Aprovada · a pagar", classe: "bg-sky-500/15 text-sky-600" },
    paga: { nome: "Paga", classe: "bg-emerald-500/15 text-emerald-600" },
    rejeitada: { nome: "Rejeitada", classe: "bg-red-500/15 text-red-600" },
    cancelada: { nome: "Cancelada", classe: "bg-slate-500/15 text-slate-500" },
}
export const brl2 = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
export const dataBr = (d: string | null | undefined) => (d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("pt-BR") : "")
export const codigoDe = (nome: string) => nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 38)
export const linkMatricula = (slug: string, codigo: string) => `${window.location.origin}/matricula/${slug}?polo=${codigo}`
export const linkPainelPolo = (token: string) => `${window.location.origin}/polo/${token}`
export const regraTexto = (tipo: string, valor: number) => (tipo === "fixo" ? `${brl2(valor)} por matrícula` : `${String(valor).replace(".", ",")}%`)
export const copiar = async (t: string) => { try { await navigator.clipboard.writeText(t); return true } catch { return false } }
export const fmtBytes = (n: number | null) => (n == null ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
export const urlArquivo = (path: string) => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/polo-materiais/${path.split("/").map(encodeURIComponent).join("/")}`
/** Padrão de cadastro: nome "Polo <Cidade>/<UF>" e código do link "<uf>-<cidade>". */
export const nomePadrao = (cidade: string, uf: string) => (cidade.trim() && uf ? `Polo ${cidade.trim()}/${uf}` : "")
export const codigoPadrao = (cidade: string, uf: string) => (cidade.trim() && uf ? codigoDe(`${uf}-${cidade}`) : "")
