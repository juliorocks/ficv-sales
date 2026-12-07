import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/types/database";

interface AuthContextValue {
    session: Session | null;
    profile: Profile | null;
    loading: boolean;
    signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
    signOut: () => Promise<void>;
    refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [carregandoSessao, setCarregandoSessao] = useState(true);
    // Perfil da Escola já consultado para o usuário da sessão (o login é compartilhado com a Faculdade:
    // sessão sem perfil aqui = sem acesso à Escola, e a tela não pode liberar nada nesse intervalo).
    const [perfilDe, setPerfilDe] = useState<string | null>(null);
    const loading = carregandoSessao || (!!session && perfilDe !== session.user.id);

    const loadProfile = useCallback(async (userId: string) => {
        const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
        setProfile((data as Profile | null) ?? null);
        setPerfilDe(userId);
    }, []);

    useEffect(() => {
        supabase.auth.getSession().then(async ({ data }) => {
            setSession(data.session);
            if (data.session) await loadProfile(data.session.user.id);
            setCarregandoSessao(false);
        });

        const { data: subscription } = supabase.auth.onAuthStateChange((_event, newSession) => {
            setSession(newSession);
            if (newSession) {
                loadProfile(newSession.user.id);
            } else {
                setProfile(null);
                setPerfilDe(null);
            }
        });

        return () => subscription.subscription.unsubscribe();
    }, [loadProfile]);

    async function signInWithPassword(email: string, password: string) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
    }

    async function signOut() {
        await supabase.auth.signOut();
    }

    async function refreshProfile() {
        if (session) await loadProfile(session.user.id);
    }

    return (
        <AuthContext.Provider value={{ session, profile, loading, signInWithPassword, signOut, refreshProfile }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth deve ser usado dentro de <AuthProvider>");
    return ctx;
}
