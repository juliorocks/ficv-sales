import { supabase } from "@/lib/supabase";
import { isoLocal } from "@/lib/agenda";

/** Lista de datas ISO entre duas datas (inclusive). */
export function datasEntre(inicio: string, fim: string) {
    const datas: string[] = [];
    const d = new Date(`${inicio}T12:00:00`);
    const f = new Date(`${fim}T12:00:00`);
    while (d <= f) {
        datas.push(isoLocal(d));
        d.setDate(d.getDate() + 1);
    }
    return datas;
}

/** Segunda a domingo da semana que contém a data. */
export function semanaDe(iso: string) {
    const d = new Date(`${iso}T12:00:00`);
    const deslocamento = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - deslocamento);
    return Array.from({ length: 7 }, (_, i) => {
        const dia = new Date(d);
        dia.setDate(d.getDate() + i);
        return isoLocal(dia);
    });
}

/** Quantos agendamentos ativos existem nas datas (para avisar antes de fechar). */
export async function contarAgendamentosAtivos(datas: string[], atendenteId: string | null) {
    let query = supabase
        .from("agendamentos")
        .select("id, agenda_horarios!inner(data, atendente_id)", { count: "exact", head: true })
        .eq("status", "agendado")
        .in("agenda_horarios.data", datas);
    if (atendenteId) query = query.eq("agenda_horarios.atendente_id", atendenteId);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
}

/** Fecha ou abre os horários das datas. Agendamentos já feitos continuam valendo. */
export async function alterarBloqueioDias({
    datas,
    atendenteId,
    bloqueado,
}: {
    datas: string[];
    atendenteId: string | null;
    bloqueado: boolean;
}) {
    let query = supabase.from("agenda_horarios").update({ bloqueado }).in("data", datas).select("id");
    if (atendenteId) query = query.eq("atendente_id", atendenteId);
    const { data, error } = await query;
    if (error) throw error;
    return data?.length ?? 0;
}

/** Apaga os horários livres das datas (quem já teve agendamento é mantido). */
export async function excluirHorariosLivres({ datas, atendenteId }: { datas: string[]; atendenteId: string | null }) {
    let query = supabase.from("agenda_horarios").select("id, agendamentos(id)").in("data", datas);
    if (atendenteId) query = query.eq("atendente_id", atendenteId);
    const { data, error } = await query;
    if (error) throw error;

    const ids = (data as unknown as { id: string; agendamentos: unknown[] }[])
        .filter((h) => h.agendamentos.length === 0)
        .map((h) => h.id);
    if (ids.length === 0) return 0;

    const { error: erroDelete } = await supabase.from("agenda_horarios").delete().in("id", ids);
    if (erroDelete) throw erroDelete;
    return ids.length;
}

export async function alterarBloqueioHorario(id: string, bloqueado: boolean) {
    const { error } = await supabase.from("agenda_horarios").update({ bloqueado }).eq("id", id);
    if (error) throw error;
}

export async function excluirHorario(id: string) {
    const { error } = await supabase.from("agenda_horarios").delete().eq("id", id);
    if (error) throw error;
}

/** Fecha ou abre horários escolhidos (por id). Agendamentos já feitos continuam valendo. */
export async function alterarBloqueioHorariosPorId(ids: string[], bloqueado: boolean) {
    if (ids.length === 0) return 0;
    const { data, error } = await supabase.from("agenda_horarios").update({ bloqueado }).in("id", ids).select("id");
    if (error) throw error;
    return data?.length ?? 0;
}

/** Quantos dos horários escolhidos têm agendamento ativo. */
export async function contarAgendamentosAtivosPorHorario(ids: string[]) {
    if (ids.length === 0) return 0;
    const { count, error } = await supabase
        .from("agendamentos")
        .select("id", { count: "exact", head: true })
        .eq("status", "agendado")
        .in("horario_id", ids);
    if (error) throw error;
    return count ?? 0;
}

/** Apaga os horários escolhidos que estão livres (quem teve agendamento é mantido). */
export async function excluirHorariosLivresPorId(ids: string[]) {
    if (ids.length === 0) return 0;
    const { data, error } = await supabase.from("agenda_horarios").select("id, agendamentos(id)").in("id", ids);
    if (error) throw error;
    const livres = (data as unknown as { id: string; agendamentos: unknown[] }[])
        .filter((h) => h.agendamentos.length === 0)
        .map((h) => h.id);
    if (livres.length === 0) return 0;
    const { error: erroDelete } = await supabase.from("agenda_horarios").delete().in("id", livres);
    if (erroDelete) throw erroDelete;
    return livres.length;
}
