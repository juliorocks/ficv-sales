import { Navigate, Outlet, NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";
import { LogoMark } from "@/components/LogoMark";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { SinoNotificacoes } from "@/components/portal/SinoNotificacoes";

/** Casca do portal dos responsáveis: sem menu da escola, só o que é do próprio responsável. */
export function PortalLayout() {
    const { profile, loading, signOut } = useAuth();

    if (loading) return null;
    if (profile && profile.role !== "responsavel") return <Navigate to="/" replace />;

    return (
        <div className="min-h-screen bg-[var(--bg-main)]">
            <header className="border-b border-[var(--border)] bg-[var(--bg-card)]">
                <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4">
                    <LogoMark />
                    <nav className="flex items-center gap-2">
                        <NavLink
                            to="/portal"
                            end
                            className={({ isActive }) => cn("rounded-full px-3 py-1.5 text-sm", isActive ? "bg-[var(--bg-card-hover)] font-medium" : "text-[var(--text-muted)]")}
                        >
                            Meus agendamentos
                        </NavLink>
                        <SinoNotificacoes />
                        <Button variant="ghost" size="sm" onClick={() => signOut()} className="rounded-full">
                            <LogOut className="h-4 w-4" /> Sair
                        </Button>
                    </nav>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-4 py-8">
                <Outlet />
            </main>
        </div>
    );
}
