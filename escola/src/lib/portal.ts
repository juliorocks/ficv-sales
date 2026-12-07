import { supabase } from "@/lib/supabase";

/** Chama a Edge Function pública de convites. Devolve a mensagem de erro do servidor, se houver. */
export async function chamarPortalConvite<T>(action: "get" | "aceitar" | "vincular", payload: Record<string, unknown>) {
    const { data, error } = await supabase.functions.invoke<T & { error?: string; codigo?: string }>("portal-convite", {
        body: { action, payload },
    });
    if (error) {
        let mensagem = "Não foi possível concluir. Tente novamente.";
        let codigo: string | undefined;
        try {
            const body = await (error as { context?: Response }).context?.json();
            if (body?.error) mensagem = body.error;
            codigo = body?.codigo;
        } catch {
            // sem corpo JSON: mantém a mensagem genérica
        }
        return { data: null, error: mensagem, codigo };
    }
    if (data?.error) return { data: null, error: data.error, codigo: data.codigo };
    return { data: data as T, error: null, codigo: undefined };
}
