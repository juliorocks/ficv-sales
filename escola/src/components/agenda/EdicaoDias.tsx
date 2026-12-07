import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, LockOpen, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isoLocal } from "@/lib/agenda";
import {
    alterarBloqueioDias,
    contarAgendamentosAtivos,
    datasEntre,
    excluirHorariosLivres,
} from "@/lib/agenda-horarios";

/** Adiciona um período (De/Até) à seleção de dias. */
export function SeletorPeriodo({ onAdicionar }: { onAdicionar: (datas: string[]) => void }) {
    const hoje = isoLocal(new Date());
    const [de, setDe] = useState(hoje);
    const [ate, setAte] = useState(hoje);

    function adicionar() {
        if (ate < de) return toast.error("A data final é anterior à inicial.");
        onAdicionar(datasEntre(de, ate));
    }

    return (
        <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
                <p className="text-xs text-[var(--text-muted)]">De</p>
                <Input type="date" className="w-40" value={de} onChange={(e) => setDe(e.target.value)} />
            </div>
            <div className="space-y-1">
                <p className="text-xs text-[var(--text-muted)]">Até</p>
                <Input type="date" className="w-40" value={ate} onChange={(e) => setAte(e.target.value)} />
            </div>
            <Button type="button" variant="outline" className="rounded-full" onClick={adicionar}>
                Selecionar período
            </Button>
        </div>
    );
}

interface EdicaoDiasBarProps {
    datas: string[];
    atendenteId: string | null;
    onLimpar: () => void;
}

/** Ações em lote sobre os dias selecionados: fechar, abrir ou excluir os horários livres. */
export function EdicaoDiasBar({ datas, atendenteId, onLimpar }: EdicaoDiasBarProps) {
    const queryClient = useQueryClient();
    const [ocupado, setOcupado] = useState(false);

    function atualizar() {
        queryClient.invalidateQueries({ queryKey: ["agenda-calendario"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-horarios-proximos"] });
        queryClient.invalidateQueries({ queryKey: ["portal-horarios"] });
    }

    async function fechar() {
        setOcupado(true);
        try {
            const marcados = await contarAgendamentosAtivos(datas, atendenteId);
            const aviso = marcados > 0
                ? `\n\n${marcados} agendamento(s) já marcado(s) nesses dias continuam valendo. Cancele-os à parte se precisar.`
                : "";
            if (!window.confirm(`Fechar os horários de ${datas.length} dia(s)? Os responsáveis não verão esses horários.${aviso}`)) return;
            const total = await alterarBloqueioDias({ datas, atendenteId, bloqueado: true });
            toast.success(`${total} horário(s) fechado(s)`);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível fechar", { description: (err as Error).message });
        } finally {
            setOcupado(false);
        }
    }

    async function abrir() {
        setOcupado(true);
        try {
            const total = await alterarBloqueioDias({ datas, atendenteId, bloqueado: false });
            toast.success(`${total} horário(s) aberto(s)`);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível abrir", { description: (err as Error).message });
        } finally {
            setOcupado(false);
        }
    }

    async function excluirLivres() {
        if (!window.confirm(`Excluir os horários livres de ${datas.length} dia(s)? Horários com agendamento são mantidos.`)) return;
        setOcupado(true);
        try {
            const total = await excluirHorariosLivres({ datas, atendenteId });
            toast.success(`${total} horário(s) excluído(s)`);
            atualizar();
        } catch (err) {
            toast.error("Não foi possível excluir", { description: (err as Error).message });
        } finally {
            setOcupado(false);
        }
    }

    return (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--bg-card-hover)] p-3">
            <p className="mr-2 text-sm font-medium">{datas.length} dia(s) selecionado(s)</p>
            <Button size="sm" className="rounded-full" onClick={fechar} disabled={ocupado}>
                {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Fechar
            </Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={abrir} disabled={ocupado}>
                <LockOpen className="h-4 w-4" /> Abrir
            </Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={excluirLivres} disabled={ocupado}>
                <Trash2 className="h-4 w-4" /> Excluir livres
            </Button>
            <Button size="sm" variant="ghost" className="rounded-full" onClick={onLimpar} disabled={ocupado}>
                <X className="h-4 w-4" /> Limpar seleção
            </Button>
        </div>
    );
}
