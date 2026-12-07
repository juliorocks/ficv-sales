import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

/** Telas da equipe. Um responsável logado é mandado para o portal. */
export function StaffRoute({ children }: { children: React.ReactNode }) {
    const { profile } = useAuth();
    if (profile?.role === "responsavel") return <Navigate to="/portal" replace />;
    return <>{children}</>;
}
