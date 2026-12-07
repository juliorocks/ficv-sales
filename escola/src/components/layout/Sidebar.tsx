import { NavLink } from "react-router-dom";
import { LayoutGrid, Plug, Users, UsersRound, ClipboardList, DoorOpen, ArrowLeftRight, FileText, Moon, Sun, LogOut, CalendarDays, Contact, CalendarClock } from "lucide-react";
import { LogoMark } from "@/components/LogoMark";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const MAIN_NAV = [
    { to: "/", label: "Visão Geral", icon: LayoutGrid, end: true },
];

const AGENDA_NAV = [
    { to: "/agenda", label: "Agendamentos", icon: CalendarDays, end: false },
    { to: "/responsaveis", label: "Responsáveis", icon: Contact, end: false },
];

const CONFIG_NAV = [
    { to: "/agenda/configuracao", label: "Horários de atendimento", icon: CalendarClock, end: false },
    { to: "/integracoes", label: "Integrações", icon: Plug, end: false },
];

const MATRICULAS_NAV = [
    { to: "/matriculas/lista-espera", label: "Lista de Espera", icon: ClipboardList, end: false },
    { to: "/matriculas/capacidade", label: "Capacidade de Turmas", icon: DoorOpen, end: false },
    { to: "/matriculas/transferencias", label: "Transferências", icon: ArrowLeftRight, end: false },
    { to: "/matriculas/relatorio", label: "Relatório executivo", icon: FileText, end: false },
];

const ADMIN_NAV = [
    { to: "/equipes", label: "Equipes", icon: UsersRound, end: false },
    { to: "/usuarios", label: "Usuários", icon: Users, end: false },
];

function initials(name: string | null | undefined) {
    if (!name) return "?";
    return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export function Sidebar() {
    const { session, profile, signOut } = useAuth();
    const { theme, toggle } = useTheme();

    return (
        <aside className="flex h-screen w-64 shrink-0 flex-col bg-[var(--bg-sidebar)] px-4 py-6">
            <div className="px-2 pb-6">
                <LogoMark />
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar">
                <p className="px-4 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Menu Principal
                </p>
                <nav className="space-y-1">
                    {MAIN_NAV.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) => cn("sidebar-item", isActive && "sidebar-item-active")}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </NavLink>
                    ))}
                </nav>

                <p className="px-4 pb-2 pt-6 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Matrículas
                </p>
                <nav className="space-y-1">
                    {MATRICULAS_NAV.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) => cn("sidebar-item", isActive && "sidebar-item-active")}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </NavLink>
                    ))}
                </nav>

                <p className="px-4 pb-2 pt-6 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Agenda
                </p>
                <nav className="space-y-1">
                    {AGENDA_NAV.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) => cn("sidebar-item", isActive && "sidebar-item-active")}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </NavLink>
                    ))}
                </nav>

                {profile?.role === "admin" && (
                    <>
                        <p className="px-4 pb-2 pt-6 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Gestão
                        </p>
                        <nav className="space-y-1">
                            {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
                                <NavLink
                                    key={to}
                                    to={to}
                                    end={end}
                                    className={({ isActive }) => cn("sidebar-item", isActive && "sidebar-item-active")}
                                >
                                    <Icon className="h-4 w-4" />
                                    {label}
                                </NavLink>
                            ))}
                        </nav>
                    </>
                )}

                <p className="px-4 pb-2 pt-6 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Configurações
                </p>
                <nav className="space-y-1">
                    {CONFIG_NAV.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) => cn("sidebar-item", isActive && "sidebar-item-active")}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </NavLink>
                    ))}
                </nav>
            </div>

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
                <button onClick={toggle} className="sidebar-item justify-start" type="button">
                    {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    {theme === "dark" ? "Modo claro" : "Modo escuro"}
                </button>

                {session && (
                    <div className="flex items-center gap-2 px-2">
                        <NavLink to="/perfil" className="flex min-w-0 flex-1 items-center gap-2 rounded-full px-2 py-1.5 hover:bg-[var(--bg-card-hover)]">
                            <Avatar className="h-7 w-7">
                                <AvatarImage src={profile?.avatar_url ?? undefined} alt={profile?.full_name ?? ""} />
                                <AvatarFallback className="text-[10px]">{initials(profile?.full_name)}</AvatarFallback>
                            </Avatar>
                            <span className="truncate text-xs font-medium text-[var(--text-main)]">
                                {profile?.full_name ?? session.user.email}
                            </span>
                        </NavLink>
                        <button
                            onClick={signOut}
                            type="button"
                            title="Sair"
                            className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                        >
                            <LogOut className="h-4 w-4" />
                        </button>
                    </div>
                )}
            </div>
        </aside>
    );
}
