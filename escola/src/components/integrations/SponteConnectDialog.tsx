import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";

interface SponteConnectDialogProps {
    connected: boolean;
    onConnected: () => void;
}

export function SponteConnectDialog({ connected, onConnected }: SponteConnectDialogProps) {
    const [open, setOpen] = useState(false);
    const [codigoCliente, setCodigoCliente] = useState("");
    const [token, setToken] = useState("");
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        const { data, error } = await supabase.functions.invoke("sponte-connect", {
            body: { action: "connect", codigo_cliente: codigoCliente, token },
        });
        setSubmitting(false);

        if (error || !data?.ok) {
            toast.error("Não foi possível conectar ao Sponte", {
                description: data?.error ?? error?.message,
            });
            return;
        }

        toast.success("Sponte conectado com sucesso");
        setOpen(false);
        setCodigoCliente("");
        setToken("");
        onConnected();
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" className="rounded-full" variant={connected ? "outline" : "default"}>
                    {connected ? "Editar credenciais" : "Conectar"}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Conectar ao Sponte</DialogTitle>
                    <DialogDescription>
                        Informe o código do cliente e o token de API fornecidos pelo Sponte para esta unidade.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="codigo_cliente">Código do cliente</Label>
                        <Input
                            id="codigo_cliente"
                            required
                            value={codigoCliente}
                            onChange={(e) => setCodigoCliente(e.target.value)}
                            placeholder="Ex.: 489166"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="token">Token de API</Label>
                        <Input
                            id="token"
                            required
                            type="password"
                            value={token}
                            onChange={(e) => setToken(e.target.value)}
                            placeholder="Token fornecido pelo Sponte"
                        />
                    </div>
                    <DialogFooter>
                        <Button type="submit" className="rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Testar e salvar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
