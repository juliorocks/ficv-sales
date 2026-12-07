import { useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LogoMark } from "@/components/LogoMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function Login() {
    const { session, profile, loading, signInWithPassword } = useAuth();
    const [params] = useSearchParams();
    const [email, setEmail] = useState(() => params.get("email") ?? "");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    if (!loading && session) {
        if (!profile) return null;
        // Volta para onde o usuário queria ir (ex.: link de agendamento) ou para a tela do seu perfil.
        const next = params.get("next");
        const destino = next && next.startsWith("/") ? next : profile.role === "responsavel" ? "/portal" : "/";
        return <Navigate to={destino} replace />;
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        const { error } = await signInWithPassword(email, password);
        setSubmitting(false);
        if (error) setError("E-mail ou senha inválidos.");
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] px-4">
            <Card className="w-full max-w-sm">
                <CardHeader className="items-center text-center">
                    <LogoMark className="mb-2 flex-col text-center [&>div]:items-center" />
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="email">E-mail</Label>
                            <Input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="password">Senha</Label>
                            <Input
                                id="password"
                                type="password"
                                autoComplete="current-password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        {error && <p className="text-sm text-destructive">{error}</p>}
                        <Button type="submit" className="w-full rounded-full" disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Entrar
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
