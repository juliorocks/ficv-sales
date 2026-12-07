import { supabase } from "@/lib/supabase";
import { caminhoConvite, urlAbsoluta } from "@/lib/agenda";

export interface AcessoGerado {
    id: string;
    url: string;
    expiraEm: string;
    geraLinkAgendamento: boolean;
}

/**
 * Gera um convite para o responsável: criar a conta (tipo "criar_conta") ou
 * redefinir a senha de quem já tem conta (tipo "redefinir_senha"). Vale 7 dias, uso único.
 */
export async function gerarConviteResponsavel(responsavelId: string, tipo: "criar_conta" | "redefinir_senha"): Promise<AcessoGerado> {
    const { data, error } = await supabase
        .from("convites_responsavel")
        .insert({ responsavel_id: responsavelId, tipo })
        .select("id, token, expira_em, gerar_link_agendamento")
        .single();
    if (error) throw error;
    return {
        id: data.id,
        url: urlAbsoluta(caminhoConvite(data.token)),
        expiraEm: data.expira_em,
        geraLinkAgendamento: data.gerar_link_agendamento,
    };
}
