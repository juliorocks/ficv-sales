// Opções curadas da Lista de Espera — valores reais extraídos da planilha
// histórica da Cidade Viva Academy (export CSV de 29/09/2026, ~1.667 linhas
// válidas). Mantidas como `text` livre no banco (não enum), então esta lista
// pode crescer sem migration — só adicionar aqui.

// Sequência escolar pra ordenar gráficos por turma (Infantil I → 3º Ano Médio).
// Os nomes seguem a planilha; "9º ANO MÉDIO" é como está nos dados importados.
export const ORDEM_TURMAS = [
    "INFANTIL I",
    "INFANTIL II",
    "INFANTIL III",
    "INFANTIL IV",
    "INFANTIL V",
    "1º ANO INICIAIS",
    "2º ANO INICIAIS",
    "3º ANO INICIAIS",
    "4º ANO INICIAIS",
    "5º ANO FINAIS",
    "6º ANO FINAIS",
    "7º ANO FINAIS",
    "8º ANO FINAIS",
    "9º ANO MÉDIO",
    "1º ANO MÉDIO",
    "2º ANO MÉDIO",
    "3º ANO MÉDIO",
] as const;

export const STATUS_LISTA = ["Ativo", "Inativo"] as const;
export type StatusLista = (typeof STATUS_LISTA)[number];

export const TURNOS = ["Manhã", "Tarde", "Integral", "Qualquer"] as const;

// As 16 turmas da planilha, na ordem em que aparecem nos dashboards originais.
// Mesma sequência escolar de ORDEM_TURMAS (formulário, filtros e cadastro).
export const SERIES = ORDEM_TURMAS;

export const PRIORIDADES = [
    "Não tem prioridade",
    "Mais de um filho na lista",
    "Prioridade irmão de aluno",
    "Prioridade mudança de turma/turno",
    "PRIORIDADE SUPREMA",
    "Mudança de turma realizada",
    "Desistência de mudança de turma",
] as const;

// Preenchido quando o registro vira matrícula de aluno novo — pra rastrear
// de onde vêm os novatos (nenhum dos dois existe no Sponte).
export const COMO_CONHECEU = [
    "Indicação/Convênios",
    "Membro da igreja/Funcionário",
    "Possui irmão na escola",
    "Mora perto/Fachada da escola",
    "Redes sociais/Outdoor/Ônibus",
    "Já estudou na escola",
] as const;

export const CONTATO_STATUS = [
    "Não contatado",
    "Agendado",
    "Contatado e aguardando resposta",
    "Contatado e sem retorno",
    "Contatado e solicitada permanência na lista",
    "Contatado e matriculado",
    "Sem interesse",
    "Contato inválido",
    "Mudança Turma OK",
    "Perdeu o prazo",
    "NOME DUPLICADO",
    "PEDIU PARA REMOVER O NOME DA LISTA",
    "NÃO CHAMAR EM NENHUMA HIPOTESE",
] as const;

/** Cor do badge de status de contato — agrupado por "temperatura" do funil. */
export function contatoStatusVariant(value: string): "success" | "secondary" | "destructive" | "outline" {
    if (value === "Contatado e matriculado" || value === "Mudança Turma OK") return "success";
    if (value === "Não contatado") return "outline";
    if (
        value === "Sem interesse" ||
        value === "Contato inválido" ||
        value === "Perdeu o prazo" ||
        value === "NÃO CHAMAR EM NENHUMA HIPOTESE" ||
        value === "PEDIU PARA REMOVER O NOME DA LISTA"
    ) {
        return "destructive";
    }
    return "secondary";
}
