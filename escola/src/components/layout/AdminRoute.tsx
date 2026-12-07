import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

/** Usar sempre dentro de <ProtectedRoute> — aqui só checa o papel. */
export function AdminRoute({ children }: { children: React.ReactNode }) {
    const { profile } = useAuth();

    if (profile && profile.role !== "admin") return <Navigate to="/" replace />;

    return <>{children}</>;
}
