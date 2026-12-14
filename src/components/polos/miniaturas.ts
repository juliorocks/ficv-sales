// Miniaturas dos materiais, geradas no navegador: imagem, 1ª página do PDF e um quadro do vídeo.
const LARGURA = 480

const paraJpeg = (c: HTMLCanvasElement): Promise<Blob | null> => new Promise((ok) => c.toBlob((b) => ok(b), "image/jpeg", 0.82))
function canvasDe(w: number, h: number) {
    const c = document.createElement("canvas")
    const k = Math.min(1, LARGURA / w)
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    const x = c.getContext("2d")!
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height)
    return { c, x }
}

async function deImagem(blob: Blob) {
    const bmp = await createImageBitmap(blob)
    const { c, x } = canvasDe(bmp.width, bmp.height)
    x.drawImage(bmp, 0, 0, c.width, c.height)
    return paraJpeg(c)
}
async function dePdf(blob: Blob) {
    const pdfjs = await import("pdfjs-dist")
    pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default
    const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise
    const pg = await doc.getPage(1)
    const base = pg.getViewport({ scale: 1 })
    const vp = pg.getViewport({ scale: Math.min(2, LARGURA / base.width) })
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height)
    const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height)
    await pg.render({ canvasContext: x, viewport: vp, canvas: c }).promise
    return paraJpeg(c)
}
function deVideo(blob: Blob): Promise<Blob | null> {
    return new Promise((ok) => {
        const url = URL.createObjectURL(blob)
        const v = document.createElement("video")
        v.muted = true; v.preload = "auto"; v.playsInline = true
        const fim = (r: Blob | null) => { URL.revokeObjectURL(url); ok(r) }
        const t = setTimeout(() => fim(null), 15000)
        v.onerror = () => { clearTimeout(t); fim(null) }
        v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2) }
        v.onseeked = async () => {
            clearTimeout(t)
            const { c, x } = canvasDe(v.videoWidth || 640, v.videoHeight || 360)
            x.drawImage(v, 0, 0, c.width, c.height)
            fim(await paraJpeg(c))
        }
        v.src = url
    })
}

/** Devolve o JPEG da miniatura, ou null quando o formato não tem (Word, Excel, ZIP…) ou a leitura falha. */
export async function gerarMiniatura(blob: Blob, mime: string | null, nome: string): Promise<Blob | null> {
    const ext = nome.toLowerCase().split(".").pop() ?? ""
    try {
        if ((mime ?? "").startsWith("image/") && !/svg/.test(mime ?? "")) return await deImagem(blob)
        if (mime === "application/pdf" || ext === "pdf") return await dePdf(blob)
        if ((mime ?? "").startsWith("video/") || ["mp4", "mov", "webm"].includes(ext)) return await deVideo(blob)
    } catch { /* sem miniatura: a tela mostra o ícone do formato */ }
    return null
}

/** Miniatura de link do YouTube; outros links não têm. */
export function miniaturaDeLink(url: string | null): string | null {
    const m = (url ?? "").match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/)
    return m ? `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg` : null
}
