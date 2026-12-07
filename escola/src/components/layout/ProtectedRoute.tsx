import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
    const { session, profile, loading, signOut } = useAuth();

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] text-sm text-[var(--text-muted)]">
                Carregando…
            </div>
        );
    }

    if (!session) return <Navigate to="/login" replace />;

    // O login é o mesmo da Faculdade; sem perfil ativo na Escola a pessoa não entra.
    if (!profile || !profile.active) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-main)] px-6 text-center">
                <p className="text-base font-medium text-[var(--text-main)]">Sem acesso à Escola</p>
                <p className="max-w-sm text-sm text-[var(--text-muted)]">
                    Este login não tem acesso ao sistema da Escola. Peça a um administrador para liberar o seu e-mail.
                </p>
                <button className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm" onClick={() => signOut()}>
                    Sair
                </button>
            </div>
        );
    }

    return <>{children}</>;
}
