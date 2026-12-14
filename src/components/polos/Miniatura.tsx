import { FileText, FileSpreadsheet, FileArchive, FileVideo, Image as Img, Link2, Presentation } from "lucide-react"
import { miniaturaDeLink } from "./miniaturas"
import { urlArquivo } from "./polosUtil"

interface Item { tipo: string; miniatura_path?: string | null; url?: string | null; nome_arquivo?: string | null; mime?: string | null; arquivo_path?: string | null }

const extDe = (m: Item) => (m.nome_arquivo ?? "").toLowerCase().split(".").pop() ?? ""
function rotulo(m: Item): { Icone: typeof FileText; nome: string; cor: string } {
    if (m.tipo === "link") return { Icone: Link2, nome: "LINK", cor: "bg-slate-200 text-slate-600" }
    const e = extDe(m)
    if (e === "pdf") return { Icone: FileText, nome: "PDF", cor: "bg-red-100 text-red-600" }
    if (["doc", "docx", "odt", "rtf", "txt"].includes(e)) return { Icone: FileText, nome: e.toUpperCase(), cor: "bg-blue-100 text-blue-600" }
    if (["xls", "xlsx", "csv"].includes(e)) return { Icone: FileSpreadsheet, nome: e.toUpperCase(), cor: "bg-emerald-100 text-emerald-600" }
    if (["ppt", "pptx", "key"].includes(e)) return { Icone: Presentation, nome: e.toUpperCase(), cor: "bg-orange-100 text-orange-600" }
    if (["mp4", "mov", "webm", "avi"].includes(e)) return { Icone: FileVideo, nome: e.toUpperCase(), cor: "bg-violet-100 text-violet-600" }
    if (["zip", "rar", "7z"].includes(e)) return { Icone: FileArchive, nome: e.toUpperCase(), cor: "bg-amber-100 text-amber-700" }
    if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(e)) return { Icone: Img, nome: e.toUpperCase(), cor: "bg-pink-100 text-pink-600" }
    return { Icone: FileText, nome: (e || "ARQ").toUpperCase().slice(0, 4), cor: "bg-slate-200 text-slate-600" }
}

/** Miniatura do material: imagem gerada no envio, capa do YouTube ou ícone do formato. */
export function Miniatura({ m, className = "" }: { m: Item; className?: string }) {
    const src = m.miniatura_path ? urlArquivo(m.miniatura_path) : m.tipo === "link" ? miniaturaDeLink(m.url ?? null) : null
    if (src) return <div className={`overflow-hidden bg-slate-100 ${className}`}><img src={src} alt="" loading="lazy" className="h-full w-full object-cover object-top" /></div>
    const { Icone, nome, cor } = rotulo(m)
    return <div className={`flex flex-col items-center justify-center gap-1 ${cor} ${className}`}><Icone className="h-7 w-7" /><span className="text-[11px] font-bold tracking-wider">{nome}</span></div>
}
