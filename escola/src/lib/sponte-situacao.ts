// Situação do contrato de matrícula, como o Sponte devolve (GetMatriculas):
// Vigente, Pré Matrícula, Encerrado, Cancelado, Rescindido.
export function situacaoMatriculaVariant(situacao: string | null): "success" | "warning" | "destructive" | "secondary" {
    if (situacao === "Vigente") return "success";
    if (situacao === "Cancelado" || situacao === "Rescindido") return "destructive";
    if (situacao === "Pré Matrícula" || situacao === "Encerrado") return "warning";
    return "secondary";
}
