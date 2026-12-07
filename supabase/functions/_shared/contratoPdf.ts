// PDF do contrato assinado: texto do contrato + anexos + página de comprovante do aceite eletrônico.
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import QRCode from "npm:qrcode@1.5.4";
import { blocosDoContrato } from "./contratoRender.ts";

const W = 595.28, H = 841.89, M = 56, LARG = W - 2 * M;
const REF = /^(CLÁUSULA \d+ª\.|PARÁGRAFO [A-ZÁÉÍÓÚ]+\.|ANEXO I)/;
// Helvetica padrão só codifica WinAnsi: o resto vira hífen (nunca derruba a geração)
const limpa = (s: string) => s.replace(/[^ -~ -ÿ–—‘’“”•…€]/g, "-").replace(/[–—]/g, "-");

export type Comprovante = {
    numero: number | string; modelo: string; modeloHash: string; rascunho: boolean;
    nome: string; cpf: string; email: string; papel: string; ip: string; agente: string; aceitoEm: string; textoHash: string;
    // código de verificação pública (documentos_emitidos): vira QR + link na página de comprovante
    autenticidade?: { codigo: string; hash: string; url: string };
};

export async function gerarPdfContrato(textos: string[], titulo: string, c: Comprovante): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    pdf.setTitle(titulo); pdf.setAuthor("Faculdade Internacional Cidade Viva"); pdf.setProducer("FICV");
    const f = await pdf.embedFont(StandardFonts.Helvetica);
    const b = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page: PDFPage = pdf.addPage([W, H]);
    let y = H - M;
    const nova = () => { page = pdf.addPage([W, H]); y = H - M; };
    const quebra = (t: string, fonte: PDFFont, tam: number, larg: number): string[] => {
        const out: string[] = []; let atual = "";
        for (const p of limpa(t).split(" ")) {
            const teste = atual ? atual + " " + p : p;
            if (fonte.widthOfTextAtSize(teste, tam) > larg && atual) { out.push(atual); atual = p; } else atual = teste;
        }
        if (atual) out.push(atual);
        return out;
    };
    const linha = (t: string, fonte: PDFFont, tam: number, x = M, cor = rgb(0.1, 0.1, 0.1)) => {
        if (y < M + tam) nova();
        page.drawText(t, { x, y: y - tam, size: tam, font: fonte, color: cor });
        y -= tam * 1.38;
    };
    const paragrafo = (t: string, tam = 9.5, recuo = 0, espaco = 5) => {
        const m = REF.exec(t);
        if (m) {
            // prefixo em negrito, resto em regular, na mesma linha
            const pre = limpa(m[0]) + " ", resto = t.slice(m[0].length).trim();
            const wPre = b.widthOfTextAtSize(pre, tam);
            const palavras = limpa(resto).split(" ");
            let atual = "", primeira = true;
            const emite = (txt: string) => {
                if (y < M + tam) nova();
                if (primeira) { page.drawText(pre, { x: M + recuo, y: y - tam, size: tam, font: b, color: rgb(0.1, 0.1, 0.1) }); page.drawText(txt, { x: M + recuo + wPre, y: y - tam, size: tam, font: f, color: rgb(0.1, 0.1, 0.1) }); primeira = false; }
                else page.drawText(txt, { x: M + recuo, y: y - tam, size: tam, font: f, color: rgb(0.1, 0.1, 0.1) });
                y -= tam * 1.38;
            };
            for (const p of palavras) {
                const teste = atual ? atual + " " + p : p;
                const larg = LARG - recuo - (primeira ? wPre : 0);
                if (f.widthOfTextAtSize(teste, tam) > larg && atual) { emite(atual); atual = p; } else atual = teste;
            }
            emite(atual);
        } else {
            for (const l of quebra(t, f, tam, LARG - recuo)) linha(l, f, tam, M + recuo);
        }
        y -= espaco;
    };

    const textosTodos = textos;
    textosTodos.forEach((texto, i) => {
        if (i > 0) nova();
        for (const bl of blocosDoContrato(texto)) {
            if (bl.tipo === "titulo") {
                y -= 4;
                for (const l of quebra(bl.texto, b, 13, LARG)) { const w = b.widthOfTextAtSize(l, 13); linha(l, b, 13, M + (LARG - w) / 2); }
                y -= 8;
            } else if (bl.tipo === "secao") {
                y -= 6; if (y < M + 40) nova();
                linha(limpa(bl.texto), b, 10.5, M, rgb(0.45, 0.33, 0.05)); y -= 3;
            } else if (bl.tipo === "tabela") {
                for (const [r, v] of bl.linhas) {
                    const ls = quebra(v || "-", f, 9.5, LARG - 130);
                    if (y < M + 14 * ls.length) nova();
                    page.drawText(limpa(r), { x: M, y: y - 9.5, size: 9.5, font: b, color: rgb(0.1, 0.1, 0.1) });
                    ls.forEach((l, k) => { page.drawText(l, { x: M + 130, y: y - 9.5 - k * 13, size: 9.5, font: f, color: rgb(0.1, 0.1, 0.1) }); });
                    y -= 13 * Math.max(1, ls.length) + 1;
                }
                y -= 5;
            } else if (bl.tipo === "item") paragrafo(bl.texto, 9.5, 14, 3);
            else paragrafo(bl.texto);
        }
    });

    // Comprovante do aceite eletrônico
    nova();
    const centro = (t: string, fonte: PDFFont, tam: number) => { const w = fonte.widthOfTextAtSize(t, tam); linha(t, fonte, tam, M + (LARG - w) / 2); };
    centro("COMPROVANTE DE ACEITE ELETRÔNICO", b, 13); y -= 6;
    if (c.rascunho) { linha("DOCUMENTO DE TESTE: modelo de contrato ainda nao publicado, sem valor juridico.", b, 9.5, M, rgb(0.75, 0.1, 0.1)); y -= 4; }
    const dados: [string, string][] = [
        ["Matrícula", String(c.numero)], ["Assinante", c.nome], ["CPF", c.cpf], ["E-mail", c.email],
        ["Condição", c.papel === "responsavel" ? "Responsável financeiro" : "Aluno (e responsável financeiro, quando for o mesmo)"],
        ["Data e hora do aceite", new Date(c.aceitoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " (horário de Brasília)"],
        ["Endereço IP", c.ip || "não identificado"], ["Dispositivo", c.agente || "não identificado"],
        ["Modelo do contrato", c.modelo], ["Impressão digital do modelo (SHA-256)", c.modeloHash],
        ["Impressão digital do texto aceito (SHA-256)", c.textoHash],
    ];
    for (const [r, v] of dados) {
        linha(limpa(r), b, 9, M, rgb(0.35, 0.35, 0.35));
        for (const l of quebra(v, f, 9.5, LARG)) linha(l, f, 9.5);
        y -= 3;
    }
    y -= 6;
    if (c.autenticidade) {
        if (y < 190) nova();
        const qr = QRCode.create(c.autenticidade.url, { errorCorrectionLevel: "M" });
        const n = qr.modules.size, lado = 96, cel = lado / n, x0 = M, y0 = y - lado;
        page.drawRectangle({ x: x0 - 4, y: y0 - 4, width: lado + 8, height: lado + 8, color: rgb(1, 1, 1) });
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.modules.data[r * n + k]) page.drawRectangle({ x: x0 + k * cel, y: y0 + (n - 1 - r) * cel, width: cel + 0.2, height: cel + 0.2, color: rgb(0, 0, 0) });
        const tx = M + lado + 16, larg = LARG - lado - 16;
        let ty = y - 8;
        const txt = (t: string, fonte: PDFFont, tam: number) => { for (const l of quebra(t, fonte, tam, larg)) { page.drawText(limpa(l), { x: tx, y: ty, size: tam, font: fonte }); ty -= tam + 3; } };
        txt("VERIFICAÇÃO DE AUTENTICIDADE", b, 9.5);
        txt(`Código: ${c.autenticidade.codigo}`, b, 10);
        txt(`Confira em ${c.autenticidade.url} ou leia o QR code. A emissão deste contrato está registrada com data, IP e hash.`, f, 8.5);
        txt(`Hash do registro (SHA-256): ${c.autenticidade.hash}`, f, 7.5);
        y = y0 - 14;
    }
    for (const l of quebra("O assinante declarou ter lido e concordado com todas as cláusulas deste contrato e do Anexo I, marcando o aceite em tela com a conclusão da matrícula. A impressão digital acima identifica de forma única o texto exato apresentado: qualquer alteração no texto muda o código. O texto aceito e os dados do aceite ficam guardados de forma imutável nos sistemas da FICV.", f, 9, LARG)) linha(l, f, 9, M, rgb(0.3, 0.3, 0.3));

    // numeração de páginas
    const total = pdf.getPageCount();
    pdf.getPages().forEach((p, i) => {
        const t = `Contrato ${c.numero}  -  página ${i + 1} de ${total}`;
        p.drawText(t, { x: W / 2 - f.widthOfTextAtSize(t, 8) / 2, y: 28, size: 8, font: f, color: rgb(0.5, 0.5, 0.5) });
    });
    return await pdf.save();
}
