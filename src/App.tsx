import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    DollarSign,
    Landmark,
    LayoutDashboard,
    Users,
    Settings,
    Tv,
    LogOut,
    TrendingUp,
    Clock,
    MessageSquare,
    Award,
    Filter,
    Calendar,
    History,
    FileUp,
    FileText,
    Trash2,
    RefreshCcw,
    BookOpen,
    ChevronRight,
    ChevronLeft,
    Loader2,
    Target,
    ArrowLeft,
    Sun,
    Moon,
    KanbanSquare,
    Search,
    Ticket as TicketIcon,
    GraduationCap,
    Layers,
    Megaphone,
    CalendarClock,
    Bot,
    Plug,
    KeyRound,
    Inbox,
    ClipboardCheck,
    Images,
    GanttChart,
    UserPlus,
    Globe,
    MapPin,
    UserCheck,
    Gift,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { reprocessAllAnalyses } from './services/reprocessor';
import { CSVUploader } from './components/CSVUploader';
import { TeamFilter } from './components/TeamFilter';
import { AutoWidthSelect } from './utils/dashboardFilters';
import { temPapel } from './utils/papeis';
import { GoalDashboard } from './components/GoalDashboard';
import { AgentProfile } from './components/AgentProfile';
import { Login } from './components/Login';
import { ForceChangePassword } from './components/ForceChangePassword';
import { AnalysisDetail } from './components/AnalysisDetail';
import { KnowledgeBase } from './components/KnowledgeBase';
import { ArcGauge, GoalsPage, useFinancialGoals } from './components/GoalGauge';
import { AgentAdmin, useAgentProfiles, AgentAvatar } from './components/AgentAdmin';
import { MyProfile } from './components/MyProfile';
import { TeamsAdmin } from './components/TeamsAdmin';
import { HistoryLog } from './components/HistoryLog';
import { UserManagement } from './components/UserManagement';
import { ConversationAnalysis } from './utils/csvProcessor';
import { supabase } from './lib/supabase';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
    RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
    LineChart, Line, CartesianGrid,
    PieChart, Pie, Legend
} from 'recharts';
import confetti from 'canvas-confetti';
import { IaStatusAlert } from './components/admin/IaStatusAlert';
import { QueryClient, QueryClientProvider, useQueryClient, useQuery } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { MatriculaConfetti } from './components/MatriculaConfetti';
import { KanbanBoard } from './components/kanban/KanbanBoard';
import { KanbanDateFilter } from './components/kanban/KanbanDateFilter';
import { CreateLeadFab } from './components/kanban/CreateLeadFab';
import { CourseManagement } from './components/admin/CourseManagement';
import { LeadSourceManagement } from './components/admin/LeadSourceManagement';
import { LossReasonManagement } from './components/admin/LossReasonManagement';
import { QuickRepliesPage } from './components/QuickReplies';
import { AuditLogPage } from './components/admin/AuditLogPage';
import { TmaSettingsManagement } from './components/admin/TmaSettingsManagement';
import { AiAgentSettings } from './components/admin/AiAgentSettings';
import { VivaConnectSettings } from './components/admin/VivaConnectSettings';
import { IntegrationsSettings } from './components/admin/IntegrationsSettings';
import { SecretariaBoard } from './components/tickets/SecretariaBoard';
import { AtendimentosView } from './components/kanban/AtendimentosView';
import { TicketQueuesSettings } from './components/admin/TicketQueuesSettings';
import { TutorVirtualSettings } from './components/admin/TutorVirtualSettings';
import { TicketDashboard } from './components/tickets/TicketDashboard';
import { SponteDashboard } from './components/SponteDashboard';
import { usePreCadastroAviso } from './hooks/use-pre-cadastro-aviso';
import { RecepcaoPage } from './components/recepcao/RecepcaoPage';
import { InadimplenciaTabs } from './components/inadimplencia/InadimplenciaTabs';
import { CampaignsDashboard } from './components/CampaignsDashboard';
import { NotificationBell } from './components/notifications/NotificationBell';
import { FollowupsPage } from './components/followups/FollowupsPage';
import { MarketingFormsList } from './components/marketing/MarketingFormsList';
import { MarketingFormSubmissions } from './components/marketing/MarketingFormSubmissions';
import { MarketingFormBuilder } from './components/marketing/MarketingFormBuilder';
import { CpaAdmin } from './components/cpa/CpaAdmin';
import { PortalBannersAdmin } from './components/admin/PortalBannersAdmin';
import { SitePainel } from './components/site/SitePainel';
import { PolosPainel } from './components/polos/PolosPainel';
import { CandidatosPainel } from './components/candidato/CandidatosPainel';
import { IndiquePainel } from './components/indique/IndiquePainel';
import { AvaGestao } from './components/ava-admin/AvaGestao';
import { AcademicoGestao } from './components/academico/AcademicoGestao';
import { ProntuarioAluno, type AlvoProntuario } from './components/academico/ProntuarioAluno';
import { BuscaAlunoGlobal } from './components/academico/BuscaAlunoGlobal';
import { ProjetoPainel } from './components/projeto/ProjetoPainel';
import { FinanceiroPainel } from './components/financeiro/FinanceiroPainel';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 1000 * 60 * 5, // 5 minutes
            retry: 1,
        },
    },
});

interface Profile {
    id: string;
    full_name: string;
    email: string;
    role: 'admin' | 'agent';
    avatar_url: string | null;
    score: number;
}

// Temporary component for navigation items
const NavItem = React.memo(({ icon: Icon, label, active, onClick, collapsed }: { icon: any, label: string, active?: boolean, onClick: () => void, collapsed?: boolean }) => (
    <button
        onClick={onClick}
        title={collapsed ? label : undefined}
        className={`sidebar-item ${active ? 'sidebar-item-active' : ''} ${collapsed ? 'justify-center px-0' : ''}`}
    >
        <Icon size={18} />
        {!collapsed && <span className="font-medium text-[13px]">{label}</span>}
    </button>
));
NavItem.displayName = 'NavItem';


// Stat card component
const StatCard = React.memo(({ title, value, subtext, icon: Icon, trend }: { title: string, value: string, subtext?: string, icon: any, trend?: string }) => (
    <div className="glass-card p-6 relative overflow-hidden active:scale-[0.98] cursor-pointer">
        <div className="flex justify-between items-start mb-6">
            <div className="p-2.5 bg-[var(--bg-card-hover)] rounded-lg border border-[var(--border)]">
                <Icon size={18} className="text-primary" />
            </div>
            <div className="pill-indicator">
                <div className="w-1 h-1 rounded-full bg-success-text" />
                <span>{trend || 'Período selecionado'}</span>
            </div>
        </div>
        <div>
            <p className="text-[var(--text-muted)] text-[11px] font-medium uppercase tracking-wider mb-2">{title}</p>
            <h3 className="text-2xl font-bold text-[var(--text-main)] mb-1">{value}</h3>
            {subtext && <p className="text-[var(--text-muted)] text-[10px]">{subtext}</p>}
        </div>
    </div>
));
StatCard.displayName = 'StatCard';


function App({ session, isDarkMode, setIsDarkMode }: { session: any, isDarkMode: boolean, setIsDarkMode: React.Dispatch<React.SetStateAction<boolean>> }) {
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState(() => localStorage.getItem('ficv_active_tab') || 'dashboard');
    const [analysisData, setAnalysisData] = useState<ConversationAnalysis[]>([]);
    const [isTvMode, setIsTvMode] = useState(false);
    // Menu lateral: pedido do usuário (30/09) pra abrir colapsado por padrão, com botão
    // pra expandir — fica salvo pra manter a escolha entre sessões.
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try { return localStorage.getItem('ficv_sidebar_collapsed') !== 'false' } catch { return true }
    });
    const toggleSidebarCollapsed = () => {
        setSidebarCollapsed(prev => {
            const next = !prev;
            try { localStorage.setItem('ficv_sidebar_collapsed', String(next)) } catch { /* sem storage */ }
            return next;
        });
    };
    const [profile, setProfile] = useState<Profile | null>(null);
    const [authLoading, setAuthLoading] = useState(true);

    // Filter states
    const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<{ start: string; end: string }>({ start: '', end: '' });
    const [isAgentFilterOpen, setIsAgentFilterOpen] = useState(false);
    const [isDateFilterOpen, setIsDateFilterOpen] = useState(false);
    const [isCourseFilterOpen, setIsCourseFilterOpen] = useState(false);
    const [availableCourses, setAvailableCourses] = useState<string[]>([]);
    const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
    const [uploadLogs, setUploadLogs] = useState<any[]>([]);
    const [rawDailyVolume, setRawDailyVolume] = useState<Record<string, number>>({});
    const [selectedAnalysis, setSelectedAnalysis] = useState<ConversationAnalysis | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [refreshProgress, setRefreshProgress] = useState({ current: 0, total: 0 });
    const [kanbanSearch, setKanbanSearch] = useState("");
    // Funil de Leads: quadro (Kanban) ou caixa de entrada estilo WhatsApp (Atendimentos)
    // 30/09: pedido do usuário — por padrão, ao entrar no menu já abre em Atendimentos
    // (só continua em Quadro se o agente explicitamente escolheu Quadro antes, por isso
    // o fallback pra quem já tinha 'quadro' salvo também mudou — ver pickKanbanView).
    const [kanbanView, setKanbanView] = useState<'quadro' | 'atendimentos'>(() => {
        try { return localStorage.getItem('ficv_kanban_view') === 'quadro' ? 'quadro' : 'atendimentos' } catch { return 'atendimentos' }
    });
    const pickKanbanView = (v: 'quadro' | 'atendimentos') => { setKanbanView(v); try { localStorage.setItem('ficv_kanban_view', v) } catch { /* sem storage */ } };
    const [kanbanAssignee, setKanbanAssignee] = useState("all"); // 'all' | 'unassigned' | profile.id — filtra o Kanban por atendente, em todas as colunas
    // Filtro de período PRÓPRIO do Kanban (data_entrada) — pedido explícito do usuário
    // 2026-09-24: a barra de Data lá em cima (dateRange/setDateRange) pertence à Visão
    // Geral (filtra análises de atendimento por outra data) e nunca filtrou leads, mesmo
    // aparecendo em cima do funil por acidente de layout.
    const [kanbanDateRange, setKanbanDateRange] = useState<{ start: string; end: string }>({ start: '', end: '' });
    const [historyAgentFilter, setHistoryAgentFilter] = useState<string | null>(null); // agente clicado em "Performance do Período" — pré-filtra Relatórios (Admin)
    const [marketingFormEditId, setMarketingFormEditId] = useState<number | null>(null); // formulário aberto no editor de Marketing > Formulários
    const [marketingFormSubmissionsId, setMarketingFormSubmissionsId] = useState<number | null>(null); // formulário aberto na tela de Respostas
    const kanbanAssigneeInit = useRef(false); // só aplica o default (perfil logado) uma vez — não sobrescreve se o agente trocar o filtro depois

    // Persist activeTab in localStorage
    useEffect(() => {
        localStorage.setItem('ficv_active_tab', activeTab);
    }, [activeTab]);
    // Secretaria/Tutor/Coordenador trabalham só com Chamados (Portal do Aluno)
    const isTicketRole = ['secretaria', 'tutor', 'coordenador', 'atendente', 'biblioteca', 'professor', 'recepcao'].includes(String(profile?.role ?? ''));
    // AVA (ambiente de estudos): admin e coordenação gerem tudo, professor só as suas disciplinas, tutor responde dúvidas
    const podeAva = ['admin', 'coordenador', 'professor', 'tutor'].includes(String(profile?.role ?? ''));
    const ehProfessor = String(profile?.role ?? '') === 'professor';
    const ehRecepcao = String(profile?.role ?? '') === 'recepcao';
    // pré-cadastro da recepção: a recepção registra; secretaria, coordenação e Comercial acompanham
    const podeRecepcao = ehRecepcao || ['admin', 'agent', 'secretaria', 'coordenador'].includes(String(profile?.role ?? '')) || temPapel(profile, 'agent');
    const podeInadimplencia = ['admin', 'agent', 'secretaria', 'coordenador'].includes(String(profile?.role ?? ''));
    const podeProntuario = podeInadimplencia;
    usePreCadastroAviso(podeRecepcao && !ehRecepcao, profile?.id);
    const [buscaAlunoAberta, setBuscaAlunoAberta] = useState(false);
    const [alvoProntuario, setAlvoProntuario] = useState<AlvoProntuario | null>(null);
    useEffect(() => {
        if (!podeProntuario) return;
        const atalho = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuscaAlunoAberta(true); } };
        window.addEventListener('keydown', atalho);
        return () => window.removeEventListener('keydown', atalho);
    }, [podeProntuario]);
    // admin/agent, ou papel principal de chamados com 'agent' como extra (ex.: secretaria que também atende o Comercial)
    const ehComercial = temPapel(profile, 'admin', 'agent');
    useEffect(() => {
        if (isTicketRole && !ehComercial && !(activeTab === 'tickets' && !ehProfessor && !ehRecepcao) && !(activeTab === 'inadimplencia' && podeInadimplencia) && !(activeTab === 'prontuario' && podeProntuario) && !(activeTab === 'ava-gestao' && podeAva) && !(activeTab === 'recepcao' && podeRecepcao)) setActiveTab(ehRecepcao ? 'recepcao' : ehProfessor ? 'ava-gestao' : 'tickets');
    }, [isTicketRole, ehComercial, activeTab, podeInadimplencia, podeProntuario, podeAva, ehProfessor, ehRecepcao, podeRecepcao]);

    // Load team selection — always validate against DB to flush corrupted localStorage values
    useEffect(() => {
        const loadTeam = async () => {
            const { data: teamList } = await supabase
                .from('teams')
                .select('id, name')
                .eq('active', true);

            const teams = (teamList ?? []) as { id: string; name: string }[];
            const validIds = teams.map(t => t.id);
            const saved = localStorage.getItem('ficv_selected_team');

            if (saved && validIds.includes(saved)) {
                setSelectedTeamId(saved);
            } else {
                // Saved value missing or corrupted — reset to Comercial
                localStorage.removeItem('ficv_selected_team');
                const comercial = teams.find(t => t.name === 'Comercial');
                if (comercial?.id) {
                    setSelectedTeamId(comercial.id);
                    localStorage.setItem('ficv_selected_team', comercial.id);
                }
            }
        };
        loadTeam();
    }, []);

    // Persist team selection in localStorage
    useEffect(() => {
        if (selectedTeamId) {
            localStorage.setItem('ficv_selected_team', selectedTeamId);
        }
    }, [selectedTeamId]);

    useEffect(() => {
        if (!session?.user?.id) return;
        fetchProfile(session.user.id);
    }, [session?.user?.id]);

    // Kanban nasce filtrado no PRÓPRIO agente logado (cada um vê só os leads dele
    // por padrão; admin vê o funil inteiro). Só uma vez — não atropela se o agente
    // trocar o filtro manualmente depois (ex: pra dar uma olhada geral).
    useEffect(() => {
        if (kanbanAssigneeInit.current || !profile) return;
        kanbanAssigneeInit.current = true;
        if (temPapel(profile, 'agent')) setKanbanAssignee(profile.id);
    }, [profile]);

    const fetchData = async (currentProfile?: any) => {
        let allLogs: any[] = [];
        let from = 0;
        const limit = 1000;
        let hasMore = true;

        const activeProfile = currentProfile || profile;

        // Determine if we need to filter by agent profile name
        let targetAgentName: string | null = null;
        if (activeProfile && temPapel(activeProfile, 'agent')) {
            targetAgentName = activeProfile.full_name;
        }

        while (hasMore) {
            let query = supabase
                .from('messages_logs')
                .select('id, protocol, contact, agent_name, agent_id, timestamp, empathy_score, clarity_score, depth_score, commercial_score, agility_score, final_score, message_count, closing_attempt, status, is_commercial, overall_conclusion, improvements')
                .order('timestamp', { ascending: false });

            // Apply filter only if agent (and we have their profile name)
            if (targetAgentName) {
                query = query.eq('agent_name', targetAgentName);
            }

            const { data, error } = await query.range(from, from + limit - 1);

            if (error) {
                console.error("Fetch error:", error);
                hasMore = false;
                break;
            }

            if (!data || data.length === 0) {
                hasMore = false;
                break;
            }

            allLogs = [...allLogs, ...data];
            if (data.length < limit) hasMore = false;
            from += limit;
        }

        console.log(`Finished fetching ${allLogs.length} logs.`);

        if (allLogs.length > 0) {
            const mappedData = allLogs.map(d => {
                let transcript = [];
                try {
                    transcript = d.message_content ? (typeof d.message_content === 'string' ? JSON.parse(d.message_content) : d.message_content) : [];
                } catch (e) {
                    console.error('Error parsing transcript:', e);
                }

                return {
                    protocol: d.protocol || '',
                    agent: d.agent_name || d.agent || 'Desconhecido',
                    contact: d.contact || 'Desconhecido',
                    finalScore: d.final_score || 0,
                    empathyScore: d.empathy_score || 0,
                    clarityScore: d.clarity_score || 0,
                    depthScore: d.depth_score || 0,
                    commercialScore: d.commercial_score || 0,
                    agilityScore: d.agility_score || 0,
                    closingAttempt: d.closing_attempt || false,
                    isCommercial: d.is_commercial !== null ? d.is_commercial : true,
                    overallConclusion: d.overall_conclusion || '',
                    improvements: d.improvements || [],
                    messageCount: d.message_count || 0,
                    date: d.timestamp || '',
                    status: d.status || 'approved',
                    transcript: transcript
                } as ConversationAnalysis;
            });
            console.log(`Successfully mapped ${mappedData.length} logs.`);
            setAnalysisData(mappedData);
        } else {
            console.warn("No logs fetched from messages_logs.");
            setAnalysisData([]);
        }

        fetchUploadLogs();
        fetchRawDailyVolume();
    };

    const fetchRawDailyVolume = async () => {
        const { data } = await supabase
            .from('widechat_raw_messages')
            .select('session_id, created_at')
            .eq('origin', 'channel'); // one row per customer message — use to count unique sessions per day
        if (!data) return;
        const seen = new Set<string>();
        const vol: Record<string, number> = {};
        for (const row of data) {
            const key = `${row.session_id}_${row.created_at?.slice(0, 10)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const day = row.created_at?.slice(0, 10);
            if (day) vol[day] = (vol[day] || 0) + 1;
        }
        setRawDailyVolume(vol);
    };

    const updateAnalysisStatus = async (protocol: string, status: 'approved' | 'invalidated') => {
        const { error } = await supabase
            .from('messages_logs')
            .update({ status })
            .eq('protocol', protocol);

        if (!error) {
            setAnalysisData(prev => prev.map(d => d.protocol === protocol ? { ...d, status } : d));
            if (selectedAnalysis?.protocol === protocol) {
                setSelectedAnalysis(prev => prev ? { ...prev, status } : null);
            }
        }
    };

    const updateAnalysisScores = async (protocol: string, newScores: any) => {
        const { error } = await supabase
            .from('messages_logs')
            .update({
                empathy_score: newScores.empathy,
                clarity_score: newScores.clarity,
                depth_score: newScores.depth,
                commercial_score: newScores.commercial,
                agility_score: newScores.agility,
                final_score: newScores.finalScore,
                is_commercial: newScores.isCommercial
            })
            .eq('protocol', protocol);

        if (error) {
            console.error('Error saving scores:', error);
            alert('Erro ao salvar no banco de dados: ' + error.message);
            return;
        }

        const updatedItem = {
            empathyScore: newScores.empathy,
            clarityScore: newScores.clarity,
            depthScore: newScores.depth,
            commercialScore: newScores.commercial,
            agilityScore: newScores.agility,
            finalScore: newScores.finalScore,
            isCommercial: newScores.isCommercial // Keep in local state
        };

        setAnalysisData(prev => prev.map(d => d.protocol === protocol ? { ...d, ...updatedItem } : d));

        if (selectedAnalysis?.protocol === protocol) {
            setSelectedAnalysis(prev => prev ? { ...prev, ...updatedItem } : null);
        }
    };



    const handleNext = () => {
        if (!selectedAnalysis) return;
        const currentIndex = filteredData.findIndex(d => d.protocol === selectedAnalysis.protocol);
        if (currentIndex < filteredData.length - 1) {
            setSelectedAnalysis(filteredData[currentIndex + 1]);
        }
    };

    const handlePrevious = () => {
        if (!selectedAnalysis) return;
        const currentIndex = filteredData.findIndex(d => d.protocol === selectedAnalysis.protocol);
        if (currentIndex > 0) {
            setSelectedAnalysis(filteredData[currentIndex - 1]);
        }
    };


    const fetchUploadLogs = async () => {
        const [{ data: logs }, { data: profData }] = await Promise.all([
            supabase.from('upload_logs').select('*').order('created_at', { ascending: false }).limit(10),
            supabase.from('profiles').select('id, full_name'),
        ]);
        if (logs) {
            const byId = Object.fromEntries((profData ?? []).map((p: any) => [p.id, p.full_name]));
            setUploadLogs(logs.map((l: any) => ({ ...l, profiles: { full_name: byId[l.uploaded_by] ?? null } })));
        }
    };

    const fetchProfile = async (userId: string) => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .single();

            if (!error && data) {
                setProfile(data);
                fetchData(data); // Pass parameter to avoid stale state in React
            }
        } catch (err) {
            console.error('Profile fetch error:', err);
        } finally {
            setAuthLoading(false);
        }
    };

    // Painel de análise atualiza ao vivo: cada avaliação nova (cron ao finalizar) recarrega os dados.
    useEffect(() => {
        if (!profile) return;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const channel = supabase
            .channel('messages-logs-live')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'messages_logs' }, () => {
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => fetchData(profile), 2000);
            })
            .subscribe();
        return () => {
            if (timer) clearTimeout(timer);
            supabase.removeChannel(channel);
        };
    }, [profile]);

    const handleLogout = () => {
        supabase.auth.signOut();
    };

    const handleDeleteLog = async (logId: string) => {
        if (!confirm('Tem certeza que deseja apagar esta importação? Isso removerá permanentemente os registros e as análises associadas a este arquivo.')) return;

        try {
            const { error } = await supabase
                .from('upload_logs')
                .delete()
                .eq('id', logId);

            if (error) throw error;

            // Refresh data
            fetchData();
        } catch (err) {
            console.error('Error deleting log:', err);
            alert('Falha ao apagar o registro.');
        }
    };


    // TV Mode Auto-cycling
    useEffect(() => {
        if (!isTvMode) return;

        const interval = setInterval(() => {
            setActiveTab(prev => prev === 'dashboard' ? 'agents' : 'dashboard');
        }, 30000); // 30 seconds

        return () => clearInterval(interval);
    }, [isTvMode]);


    // Date Presets Logic
    const setDatePreset = (preset: string) => {
        const now = new Date();
        const start = new Date();
        let end = new Date();

        switch (preset) {
            case 'today':
                start.setHours(0, 0, 0, 0);
                break;
            case 'week':
                start.setDate(now.getDate() - now.getDay());
                start.setHours(0, 0, 0, 0);
                break;
            case 'month':
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'semester':
                const month = now.getMonth();
                start.setMonth(month < 6 ? 0 : 6);
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'year':
                start.setMonth(0);
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            default:
                setDateRange({ start: '', end: '' });
                return;
        }
        setDateRange({
            start: start.toISOString().split('T')[0],
            end: end.toISOString().split('T')[0]
        });
    };

    // Mapa nome-do-agente -> equipe do SETOR, só de `agent_profiles.team_id` (equipe principal).
    // NÃO usa `agent_team`: aquela tabela é o roster do webhook do WideChat e inclui gente que
    // atende o número comercial mas não é do setor (Matheus, Tyago, Julio) — lendo dela, esses
    // agentes apareciam no gráfico da Comercial com 4–16 conversas contra milhares dos outros.
    // AgentAdmin/TeamsAdmin mantêm `team_id` coerente. O nome que casa com
    // `messages_logs.agent_name` é o `agent_profiles.name`.
    const [agentTeamMap, setAgentTeamMap] = useState<Record<string, string>>({});
    useEffect(() => {
        (async () => {
            const { data } = await supabase.from('agent_profiles').select('name, team_id');
            const map: Record<string, string> = {};
            (data ?? []).forEach((a: any) => { if (a.name && a.team_id) map[a.name] = a.team_id; });
            setAgentTeamMap(map);
        })();
    }, []);

    // Lista de agentes/admins pro filtro "Atendente" do Kanban (leads.assigned_to_id
    // -> profiles.id, diferente do agentTeamMap acima que é sobre agent_profiles/nome).
    // team_id é uma coluna PRÓPRIA de `profiles` (migration 20260924190000), desacoplada
    // de `agent_team` (roster do webhook) e de `agent_profiles.team_id` (métricas de
    // outra identidade de agente, sem FK pra profiles) — só serve pra este filtro.
    const [kanbanAgentsList, setKanbanAgentsList] = useState<{ id: string; full_name: string; team_id: string | null }[]>([]);
    useEffect(() => {
        (async () => {
            const { data } = await supabase.from('profiles').select('id, full_name, team_id').in('role', ['admin', 'agent']).order('full_name');
            setKanbanAgentsList((data ?? []).filter((p: any) => p.full_name));
        })();
    }, []);
    // Filtro de Departamento do Kanban — narrows a lista de Atendentes pra só quem é
    // daquele departamento (pedido explícito do usuário 2026-09-24: "quero filtrar por
    // departamentos e que fiquem apenas os atendentes ligados ao departamento
    // selecionado"). Trocar de departamento limpa o atendente selecionado, pra não
    // ficar um filtro de agente de outro departamento escondido/inválido.
    const [kanbanTeamId, setKanbanTeamId] = useState<string | null>(null);
    // "Sem equipe" é uma equipe cadastrada, mas sem ninguém — no filtro ela significa
    // "a fila que ninguém pegou": leads sem atendente + atendentes sem departamento.
    const [noTeamId, setNoTeamId] = useState<string | null>(null);
    // "Secretaria" no filtro troca o funil de vendas pelo quadro de CHAMADOS (a Secretaria
    // atende pelo Portal do Aluno — pedido do usuário 25/09)
    const [secretariaTeamId, setSecretariaTeamId] = useState<string | null>(null);
    // Comercial = dono da fila sem atendente (lead novo é do comercial) — 25/09
    const [comercialTeamId, setComercialTeamId] = useState<string | null>(null);
    useEffect(() => {
        supabase.from('teams').select('id, name').then(({ data }) => {
            setNoTeamId((data ?? []).find((t: any) => /sem equipe/i.test(t.name ?? ''))?.id ?? null);
            setSecretariaTeamId((data ?? []).find((t: any) => /secretaria/i.test(t.name ?? ''))?.id ?? null);
            setComercialTeamId((data ?? []).find((t: any) => /comercial/i.test(t.name ?? ''))?.id ?? null);
        });
    }, []);
    const kanbanIsNoTeam = !!kanbanTeamId && kanbanTeamId === noTeamId;
    const kanbanAgentsInTeam = useMemo(
        () => !kanbanTeamId ? kanbanAgentsList
            : kanbanAgentsList.filter(a => a.team_id === kanbanTeamId || (kanbanIsNoTeam && !a.team_id)),
        [kanbanAgentsList, kanbanTeamId, kanbanIsNoTeam]
    );
    // filtro de departamento → ids dos atendentes (+ '__unassigned__' = incluir leads sem atendente)
    const kanbanTeamAgentIds = kanbanTeamId
        ? [...kanbanAgentsInTeam.map(a => a.id), ...((kanbanIsNoTeam || kanbanTeamId === comercialTeamId) ? ['__unassigned__'] : [])]
        : undefined;

    // Filter results
    const filteredData = useMemo(() => {
        const result = analysisData.filter(d => {
            const matchesAgent = selectedAgents.length === 0 || selectedAgents.includes('all') || selectedAgents.includes(d.agent);

            let matchesDate = true;
            if (dateRange.start || dateRange.end) {
                const itemDate = new Date(d.date).getTime();
                if (dateRange.start) {
                    const startDate = new Date(dateRange.start).getTime();
                    if (itemDate < startDate) matchesDate = false;
                }
                if (dateRange.end) {
                    // End date should include the whole day
                    const endDate = new Date(dateRange.end);
                    endDate.setHours(23, 59, 59, 999);
                    if (itemDate > endDate.getTime()) matchesDate = false;
                }
            }

            // Team filter: check if agent belongs to selected team
            let matchesTeam = true;
            if (selectedTeamId) {
                matchesTeam = agentTeamMap[d.agent] === selectedTeamId;
            }

            return matchesAgent && matchesDate && matchesTeam;
        });
        return result;
    }, [analysisData, selectedAgents, selectedTeamId, dateRange, agentTeamMap]);

    // Valid data for scores (exclude invalidated and unanalyzed score=0 records)
    const validData = useMemo(() => filteredData.filter(d => d.status === 'approved' && d.finalScore > 0), [filteredData]);

    // Date-only filtered data for HistoryLog (no agent/team filter — it has its own)
    const dateFilteredData = useMemo(() => {
        if (!dateRange.start && !dateRange.end) return analysisData;
        return analysisData.filter(d => {
            const itemDate = new Date(d.date).getTime();
            if (dateRange.start && itemDate < new Date(dateRange.start).getTime()) return false;
            if (dateRange.end) {
                const endDate = new Date(dateRange.end);
                endDate.setHours(23, 59, 59, 999);
                if (itemDate > endDate.getTime()) return false;
            }
            return true;
        });
    }, [analysisData, dateRange]);


    // Dropdown "Todos Agentes": só quem é da equipe selecionada (antes listava todo mundo dos logs,
    // inclusive de outros setores, mesmo com a Comercial ativa).
    const agentsList = useMemo(() => {
        const names = Array.from(new Set(analysisData.map(d => d.agent)));
        return selectedTeamId ? names.filter(n => agentTeamMap[n] === selectedTeamId) : names;
    }, [analysisData, selectedTeamId, agentTeamMap]);

    // Real data calculations
    const agentStats = useMemo(() => {
        return validData.reduce((acc: any, curr) => {
            if (!acc[curr.agent]) {
                acc[curr.agent] = { name: curr.agent, totalScore: 0, count: 0, sales: 0 };
            }
            acc[curr.agent].totalScore += curr.finalScore;
            acc[curr.agent].count += 1;
            if (curr.closingAttempt) acc[curr.agent].sales += 1;
            return acc;
        }, {});
    }, [validData]);


    const realAgentData = useMemo(() => {
        return Object.values(agentStats)
            .map((agent: any) => ({
                name: agent.name,
                value: Number((agent.totalScore / agent.count).toFixed(1)),
                sales: agent.sales,
                count: agent.count
            }))
            .sort((a: any, b: any) => b.value - a.value);
    }, [agentStats]);

    const leaderboardData = useMemo(() => {
        return realAgentData.slice(0, 3).map((agent: any, idx) => ({
            ...agent,
            rank: idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'
        }));
    }, [realAgentData]);

    const totalSales = useMemo(() => validData.filter(d => d.closingAttempt).length, [validData]);

    // Matrícula de verdade só conta como "conversão" se veio de um atendimento rastreado —
    // antes isso comparava TODAS as matrículas do Sponte no período contra o total de
    // atendimentos (duas contagens soltas, sem vínculo nenhuma com a outra: uma aluna
    // matriculada direto na secretaria contava igual a quem foi fechada por um agente).
    // Pedido do usuário 09/10: "deveria ser quem se matriculou proveniente dos
    // atendimentos". Reusa a MESMA atribuição atendimento→matrícula por telefone/nome (com
    // janela de 30 dias) já usada no relatório "Matrículas" (SponteDashboard) e no recálculo
    // do score Comercial da IA — os três números agora concordam entre si. Busca TODAS as
    // matrículas (não só as do período): o cálculo precisa do histórico completo de cada
    // aluna pra saber se é matrícula nova ou renovação (~3.800 linhas, tranquilo sem filtro).
    // Mesma regra da tela de Matrículas por agente (usa matricula_atribuicao + telefone do Portal): os números concordam.
    const { data: matriculaRpc } = useQuery({
        queryKey: ['matriculas-por-agente', dateRange.start, dateRange.end, selectedCourses],
        staleTime: 5 * 60_000,
        queryFn: async () => {
            // Lê o cache horário (matriculas_validas_cache): a RPC direta leva ~13 s e o papel authenticated corta em 8 s.
            const { data, error } = await supabase.rpc('matriculas_validas_resumo', {
                p_inicio: dateRange.start || '2026-01-01',
                p_fim: dateRange.end || new Date().toISOString().slice(0, 10),
                p_cursos: selectedCourses.length > 0 ? selectedCourses : null,
            });
            if (error) throw error;
            return data as { porAgente: { agentName: string; matriculas: number }[] };
        },
    });

    // Recorte de agente/equipe aplicado ao resultado da RPC (a data e o curso já vão na consulta).
    const matriculaAttribution = useMemo(() => ({
        porAgente: (matriculaRpc?.porAgente ?? []).filter(a =>
            (selectedAgents.length === 0 || selectedAgents.includes('all') || selectedAgents.includes(a.agentName)) &&
            (!selectedTeamId || agentTeamMap[a.agentName] === selectedTeamId)),
    }), [matriculaRpc, selectedAgents, selectedTeamId, agentTeamMap]);

    const matriculasConvertidas = useMemo(
        () => matriculaAttribution.porAgente.reduce((sum, a) => sum + a.matriculas, 0),
        [matriculaAttribution]
    );

    const conversionRate = useMemo(() => {
        if (filteredData.length === 0) return 0;
        return (matriculasConvertidas / filteredData.length) * 100;
    }, [matriculasConvertidas, filteredData.length]);

    const avgScore = useMemo(() => {
        return validData.length > 0
            ? (validData.reduce((sum: number, d: ConversationAnalysis) => sum + d.finalScore, 0) / validData.length).toFixed(1)
            : '0.0';
    }, [validData]);




    // Fetch distinct courses from Sponte for the course filter
    useEffect(() => {
        const fetchCourses = async () => {
            const all = new Set<string>();
            for (let from = 0; ; from += 1000) {
                const { data } = await supabase
                    .from('sponte_matriculas')
                    .select('nome_curso')
                    .range(from, from + 999);
                data?.forEach((r: any) => r.nome_curso && all.add(r.nome_curso));
                if (!data || data.length < 1000) break;
            }
            setAvailableCourses(Array.from(all).sort());
        };
        fetchCourses();
    }, []);

    // Close dropdowns on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (!(event.target as Element).closest('.filter-container')) {
                setIsAgentFilterOpen(false);
                setIsDateFilterOpen(false);
                setIsCourseFilterOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const displayAgentData = leaderboardData;
    const conversionChartData = realAgentData;

    // Build complete daily calendar for selected period (shows ALL days, not just ones with data)
    const dailyData = useMemo(() => {
        const toKey = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const toISODay = (d: Date) => d.toISOString().slice(0, 10);
        const counts: Record<string, number> = {};
        // Use filteredData (all conversations, not just scored) for volume count
        filteredData.forEach(d => {
            const k = toKey(new Date(d.date));
            counts[k] = (counts[k] || 0) + 1;
        });

        const start = dateRange.start ? new Date(dateRange.start + 'T00:00:00') : (() => { const d = new Date(); d.setDate(d.getDate() - 29); return d; })();
        const end = dateRange.end ? new Date(dateRange.end + 'T23:59:59') : new Date();
        const days: { name: string; value: number }[] = [];
        const cursor = new Date(start);
        while (cursor <= end) {
            const key = toKey(cursor);
            const isoDay = toISODay(cursor);
            const analyzed = counts[key] || 0;
            const raw = rawDailyVolume[isoDay] || 0;
            days.push({ name: cursor.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), value: Math.max(analyzed, raw) });
            cursor.setDate(cursor.getDate() + 1);
        }
        return days;
    }, [filteredData, dateRange, rawDailyVolume]);

    // Agent volume for Pie Chart
    const agentVolumeData = useMemo(() => {
        const vol: Record<string, number> = {};
        validData.forEach(d => { vol[d.agent] = (vol[d.agent] || 0) + 1; });
        return Object.entries(vol).map(([name, value]) => ({ name, value })).sort((a: any, b: any) => b.value - a.value).slice(0, 6);
    }, [validData]);


    // Monthly evolution per agent — sorted chronologically (Jan → Dec)
    const monthlyEvolution = useMemo(() => {
        // Use sortable key: { '202601': { label: 'jan. de 26', agents: {...} } }
        const byMonth: Record<string, { label: string; agents: Record<string, { total: number; count: number }> }> = {};

        validData.forEach(d => {
            const dt = new Date(d.date);
            const sortKey = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}`; // e.g. '202601'
            const label = dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });  // 'jan. de 26'
            if (!byMonth[sortKey]) byMonth[sortKey] = { label, agents: {} };
            if (!byMonth[sortKey].agents[d.agent]) byMonth[sortKey].agents[d.agent] = { total: 0, count: 0 };
            byMonth[sortKey].agents[d.agent].total += d.finalScore;
            byMonth[sortKey].agents[d.agent].count += 1;
        });

        const allAgents = Array.from(new Set(validData.map(d => d.agent))).slice(0, 5);


        // Sort keys chronologically (ascending) then build rows
        const data = Object.entries(byMonth)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, { label, agents }]) => {
                const row: any = { month: label };
                allAgents.forEach(agent => {
                    row[agent] = agents[agent] ? Number((agents[agent].total / agents[agent].count).toFixed(1)) : null;
                });
                return row;
            });

        return { data, agents: allAgents };
    }, [validData]);
    // Agent profiles for photo mapping in the bar chart
    const { profiles: agentProfilesList } = useAgentProfiles();
    // Foto que a própria agente configurou em "Meu Perfil" (profiles.avatar_url) tem prioridade sobre agent_profiles.photo_url
    const { data: avatarPorNome } = useQuery({
        queryKey: ['profiles-avatar'],
        staleTime: 5 * 60_000,
        queryFn: async () => {
            const { data } = await supabase.from('profiles').select('full_name, avatar_url').not('avatar_url', 'is', null);
            const m: Record<string, string> = {};
            (data ?? []).forEach((r: any) => { if (r.full_name && r.avatar_url) m[r.full_name] = r.avatar_url; });
            return m;
        },
    });

    // Derive selected period from active date filter (follows the filter, not today)
    const selectedFilterDate = dateRange.start ? new Date(dateRange.start + 'T00:00:00') : new Date();
    const selectedYear = selectedFilterDate.getFullYear();
    const selectedMonth = selectedFilterDate.getMonth() + 1; // 1-indexed
    const selectedSemester = selectedMonth <= 6 ? 1 : 2;

    const { goals: financialGoals } = useFinancialGoals(selectedYear);

    const PIE_COLORS = ['#5551FF', '#8B8BFF', '#00D4AA', '#FFB347', '#FF6B9D', '#A78BFA'];

    // Get all months in the selected range for average calculation
    const periodMonths = useMemo(() => {
        if (!dateRange.start || !dateRange.end) return [selectedMonth];
        const s = new Date(dateRange.start + 'T12:00:00');
        const e = new Date(dateRange.end + 'T12:00:00');
        const months = [];
        const curr = new Date(s);
        curr.setDate(1);
        while (curr <= e) {
            months.push(curr.getMonth() + 1);
            curr.setMonth(curr.getMonth() + 1);
            if (curr.getFullYear() !== selectedYear) break;
        }
        return months.length > 0 ? months : [selectedMonth];
    }, [dateRange, selectedMonth, selectedYear]);

    const activeGoals = financialGoals.filter(g => periodMonths.includes(g.month));
    const isMultiMonth = periodMonths.length > 1;

    // Financial goals — tied to the selected filter period
    // Período que cruza os dois semestres (ex.: o ano todo): soma o ano inteiro em vez de só o semestre do mês inicial
    const spansBothSemesters = periodMonths.some(m => m <= 6) && periodMonths.some(m => m > 6);
    const semMonths = spansBothSemesters
        ? financialGoals
        : financialGoals.filter(g => (selectedSemester === 1 ? g.month <= 6 : g.month > 6));
    const monthTarget = activeGoals.reduce((a, g) => a + g.monthly_target, 0) / (periodMonths.length || 1);
    const monthAchieved = activeGoals.reduce((a, g) => a + g.monthly_achieved, 0) / (periodMonths.length || 1);
    const semTarget = semMonths.reduce((a, g) => a + g.monthly_target, 0);
    const semAchieved = semMonths.reduce((a, g) => a + g.monthly_achieved, 0);

    const LINE_COLORS = ['#5551FF', '#00D4AA', '#FFB347', '#FF6B9D', '#A78BFA'];
    // Cor fixa por agente (mesma nos gráficos de barra, linha e pizza): posição na lista ordenada por nome, não na ordem de cada gráfico
    const agentColor = (name: string) => {
        const nomes = [...new Set(agentProfilesList.map((p: any) => p.name as string))].sort((a, b) => a.localeCompare(b));
        let i = nomes.indexOf(name);
        if (i < 0) { i = 0; for (const ch of name) i = (i * 31 + ch.charCodeAt(0)) >>> 0; }
        return LINE_COLORS[i % LINE_COLORS.length];
    };

    const globalRadarData = useMemo(() => {
        const radarScores = { empathy: 0, clarity: 0, depth: 0, commercial: 0, agility: 0, count: validData.length || 1 };
        validData.forEach(d => {
            radarScores.empathy += d.empathyScore;
            radarScores.clarity += d.clarityScore;
            radarScores.depth += d.depthScore;
            radarScores.commercial += d.commercialScore;
            radarScores.agility += d.agilityScore;
        });


        return [
            { subject: 'Empatia', A: Number((radarScores.empathy / radarScores.count).toFixed(1)) },
            { subject: 'Clareza', A: Number((radarScores.clarity / radarScores.count).toFixed(1)) },
            { subject: 'Profundidade', A: Number((radarScores.depth / radarScores.count).toFixed(1)) },
            { subject: 'Comercial', A: Number((radarScores.commercial / radarScores.count).toFixed(1)) },
            { subject: 'Agilidade', A: Number((radarScores.agility / radarScores.count).toFixed(1)) }
        ];
    }, [validData]);


    return (
        <div className={`flex min-h-screen bg-transparent ${isTvMode ? 'overflow-hidden' : ''}`}>
            {/* TV Mode Exit Button - always visible when in TV mode */}
            {isTvMode && (
                <button
                    onClick={() => setIsTvMode(false)}
                    className="fixed top-4 right-4 z-[9999] flex items-center gap-2 bg-[var(--bg-card)]/80 border border-[var(--border)] rounded-xl px-4 py-2.5 text-sm font-bold text-[var(--text-main)] hover:border-primary hover:text-primary transition-all backdrop-blur-md shadow-2xl"
                >
                    <ArrowLeft size={16} /> Voltar ao Menu
                </button>
            )}
            {/* Sidebar */}
            {!isTvMode && (
                <aside className={`${sidebarCollapsed ? 'w-[76px]' : 'w-[240px]'} flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border)] fixed h-screen z-50 transition-all duration-200`}>
                    <button
                        onClick={toggleSidebarCollapsed}
                        title={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
                        className="absolute -right-3 top-20 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] hover:text-primary hover:border-primary shadow-sm transition-all"
                    >
                        {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                    </button>

                    <div className={`pt-6 pb-8 flex gap-2 ${sidebarCollapsed ? 'flex-col items-center px-2' : 'items-center justify-between px-4'}`}>
                        <img
                            src="https://siteficv.vercel.app/images/test-logo.png"
                            alt="FICV"
                            className={sidebarCollapsed ? 'h-8 max-w-[48px] object-contain' : 'h-16 w-auto object-contain'}
                            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        {profile && (
                            <NotificationBell
                                profile={profile}
                                onOpenTab={setActiveTab}
                            />
                        )}
                    </div>

                    <div className={`py-2 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar ${sidebarCollapsed ? 'px-2' : 'px-4'}`}>
                        {/* Secretaria/Tutor/Coordenador: só Chamados (sem CRM de vendas) */}
                        {isTicketRole && !ehComercial ? (<>
                        {!sidebarCollapsed && <p className="text-[10px] text-[var(--text-muted)] font-bold tracking-widest uppercase mb-4 px-2">Atendimento ao Aluno</p>}
                        <nav className="space-y-1">
                            {podeRecepcao && <NavItem collapsed={sidebarCollapsed} icon={UserPlus} label="Recepção" active={activeTab === 'recepcao'} onClick={() => setActiveTab('recepcao')} />}
                            {!ehProfessor && !ehRecepcao && <NavItem collapsed={sidebarCollapsed} icon={TicketIcon} label="Chamados" active={activeTab === 'tickets'} onClick={() => setActiveTab('tickets')} />}
                            {podeAva && <NavItem collapsed={sidebarCollapsed} icon={GraduationCap} label="AVA" active={activeTab === 'ava-gestao'} onClick={() => setActiveTab('ava-gestao')} />}
                            {podeProntuario && <NavItem collapsed={sidebarCollapsed} icon={Search} label="Alunos" active={activeTab === 'prontuario'} onClick={() => { setAlvoProntuario(null); setActiveTab('prontuario'); }} />}
                            {podeInadimplencia && <NavItem collapsed={sidebarCollapsed} icon={DollarSign} label="Inadimplência" active={activeTab === 'inadimplencia'} onClick={() => setActiveTab('inadimplencia')} />}
                        </nav>
                        </>) : (<>
                        {!sidebarCollapsed && <p className="text-[10px] text-[var(--text-muted)] font-bold tracking-widest uppercase mb-4 px-2">Menu Principal</p>}
                        <nav className="space-y-1">
                            <NavItem collapsed={sidebarCollapsed} icon={LayoutDashboard} label="Visão Geral" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />

                            <div className="space-y-1">
                                <NavItem
                                    icon={KanbanSquare}
                                    label="Leads (Kanban)"
                                    active={activeTab.startsWith('kanban')}
                                    onClick={() => setActiveTab('kanban')}
                                    collapsed={sidebarCollapsed}
                                />
                                {!sidebarCollapsed && activeTab.startsWith('kanban') && (
                                    <div className="ml-6 flex flex-col gap-1 border-l border-primary/20 pl-2 mt-1 animate-in slide-in-from-left-2 duration-200">
                                        <button
                                            onClick={() => setActiveTab('kanban')}
                                            className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                        >
                                            Quadro Kanban
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('kanban-courses')}
                                            className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-courses' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                        >
                                            Cursos
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('kanban-sources')}
                                            className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-sources' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                        >
                                            Canais de Aquisição
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('kanban-reasons')}
                                            className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-reasons' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                        >
                                            Motivos de Perda
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('kanban-quick-replies')}
                                            className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-quick-replies' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                        >
                                            Mensagens Rápidas
                                        </button>
                                        {profile?.role === 'admin' && (
                                            <button
                                                onClick={() => setActiveTab('kanban-audit')}
                                                className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-audit' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                            >
                                                Logs de Auditoria
                                            </button>
                                        )}
                                        {profile?.role === 'admin' && (
                                            <button
                                                onClick={() => setActiveTab('kanban-tma')}
                                                className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'kanban-tma' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                            >
                                                Meta de TMA
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {(profile?.role === 'admin' || profile?.role === 'agent') && <NavItem collapsed={sidebarCollapsed} icon={ClipboardCheck} label="Avaliação CPA" active={activeTab === 'cpa'} onClick={() => setActiveTab('cpa')} />}
                            {(profile?.role === 'admin') && <NavItem collapsed={sidebarCollapsed} icon={Users} label="Agentes" active={activeTab === 'agents'} onClick={() => setActiveTab('agents')} />}
                            {(profile?.role === 'agent') && <NavItem collapsed={sidebarCollapsed} icon={Award} label="Meu Desempenho" active={activeTab === 'performance'} onClick={() => setActiveTab('performance')} />}
                            {(profile?.role === 'admin') && <NavItem collapsed={sidebarCollapsed} icon={Target} label="Metas" active={activeTab === 'goals'} onClick={() => setActiveTab('goals')} />}
                            {(profile?.role === 'admin') && <NavItem collapsed={sidebarCollapsed} icon={FileUp} label="Uploads" active={activeTab === 'uploads'} onClick={() => setActiveTab('uploads')} />}
                            <NavItem collapsed={sidebarCollapsed} icon={BookOpen} label="Base de Conhecimento" active={activeTab === 'knowledge'} onClick={() => setActiveTab('knowledge')} />
                            {ehComercial && (
                                <NavItem collapsed={sidebarCollapsed} icon={CalendarClock} label="Follow-ups" active={activeTab === 'followups'} onClick={() => setActiveTab('followups')} />
                            )}
                            {(profile?.role === 'admin' || isTicketRole) && (
                                <NavItem collapsed={sidebarCollapsed} icon={TicketIcon} label="Tickets" active={activeTab === 'tickets'} onClick={() => setActiveTab('tickets')} />
                            )}
                            {profile?.role === 'admin' && (
                                <NavItem collapsed={sidebarCollapsed} icon={Layers} label="Acadêmico" active={activeTab === 'academico'} onClick={() => setActiveTab('academico')} />
                            )}
                            {profile?.role === 'admin' && (
                                <NavItem collapsed={sidebarCollapsed} icon={GraduationCap} label="AVA" active={activeTab === 'ava-gestao'} onClick={() => setActiveTab('ava-gestao')} />
                            )}
                            {podeRecepcao && (
                                <NavItem collapsed={sidebarCollapsed} icon={UserPlus} label="Recepção" active={activeTab === 'recepcao'} onClick={() => setActiveTab('recepcao')} />
                            )}
                            {ehComercial && (
                                <NavItem collapsed={sidebarCollapsed} icon={GraduationCap} label="Matrículas" active={activeTab === 'matriculas'} onClick={() => setActiveTab('matriculas')} />
                            )}
                            {ehComercial && (
                                <NavItem collapsed={sidebarCollapsed} icon={Gift} label="Indique e Ganhe" active={activeTab === 'indique'} onClick={() => setActiveTab('indique')} />
                            )}
                            {podeProntuario && (
                                <NavItem collapsed={sidebarCollapsed} icon={Search} label="Alunos" active={activeTab === 'prontuario'} onClick={() => { setAlvoProntuario(null); setActiveTab('prontuario'); }} />
                            )}
                            {(ehComercial || podeInadimplencia) && (
                                <NavItem collapsed={sidebarCollapsed} icon={DollarSign} label="Inadimplência" active={activeTab === 'inadimplencia'} onClick={() => setActiveTab('inadimplencia')} />
                            )}
                            {profile?.role === 'admin' && (
                                <NavItem collapsed={sidebarCollapsed} icon={Landmark} label="Financeiro" active={activeTab === 'financeiro'} onClick={() => setActiveTab('financeiro')} />
                            )}
                            {(profile?.role === 'admin') && (
                                <div className="space-y-1">
                                    <NavItem
                                        icon={Megaphone}
                                        label="Marketing"
                                        active={activeTab.startsWith('marketing') || activeTab === 'campanhas'}
                                        onClick={() => setActiveTab('marketing-forms')}
                                        collapsed={sidebarCollapsed}
                                    />
                                    {!sidebarCollapsed && (activeTab.startsWith('marketing') || activeTab === 'campanhas') && (
                                        <div className="ml-6 flex flex-col gap-1 border-l border-primary/20 pl-2 mt-1 animate-in slide-in-from-left-2 duration-200">
                                            <button
                                                onClick={() => { setMarketingFormEditId(null); setActiveTab('marketing-forms') }}
                                                className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab.startsWith('marketing-forms') ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                            >
                                                Formulários
                                            </button>
                                            <button
                                                onClick={() => setActiveTab('campanhas')}
                                                className={`text-[11px] py-1.5 px-3 rounded-lg text-left transition-all ${activeTab === 'campanhas' ? 'bg-primary/10 text-primary font-bold' : 'text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]'}`}
                                            >
                                                Campanhas (Ads)
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                            {(profile?.role === 'admin') && <NavItem collapsed={sidebarCollapsed} icon={Tv} label="Dashboard Live" active={isTvMode} onClick={() => setIsTvMode(!isTvMode)} />}
                        </nav>
                        </>)}

                        {profile?.role === 'admin' && (
                            <>
                                {!sidebarCollapsed && <p className="text-[10px] text-[var(--text-muted)] font-bold tracking-widest uppercase mt-8 mb-4 px-2">Site</p>}
                                <nav className="space-y-1">
                                    <NavItem collapsed={sidebarCollapsed} icon={Globe} label="Site institucional" active={activeTab === 'site'} onClick={() => setActiveTab('site')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={MapPin} label="Polos e parceiros" active={activeTab === 'polos'} onClick={() => setActiveTab('polos')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={UserCheck} label="Candidatos" active={activeTab === 'candidatos'} onClick={() => setActiveTab('candidatos')} />
                                </nav>
                            </>
                        )}

                        {profile?.role === 'admin' && (
                            <>
                                {!sidebarCollapsed && <p className="text-[10px] text-[var(--text-muted)] font-bold tracking-widest uppercase mt-8 mb-4 px-2">Gestão</p>}
                                <nav className="space-y-1">
                                    <NavItem collapsed={sidebarCollapsed} icon={Users} label="Equipes" active={activeTab === 'teams'} onClick={() => setActiveTab('teams')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Users} label="Usuários" active={activeTab === 'users'} onClick={() => setActiveTab('users')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Inbox} label="Filas de Atendimento" active={activeTab === 'ticket-queues'} onClick={() => setActiveTab('ticket-queues')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={GraduationCap} label="Tutor Virtual" active={activeTab === 'tutor-virtual'} onClick={() => setActiveTab('tutor-virtual')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Images} label="Banners do Portal" active={activeTab === 'portal-banners'} onClick={() => setActiveTab('portal-banners')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={GanttChart} label="Painel do Projeto" active={activeTab === 'projeto'} onClick={() => setActiveTab('projeto')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={KeyRound} label="Integrações" active={activeTab === 'integrations'} onClick={() => setActiveTab('integrations')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Bot} label="IA de Atendimento" active={activeTab === 'ai-agent'} onClick={() => setActiveTab('ai-agent')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Plug} label="VivaConnect" active={activeTab === 'vivaconnect'} onClick={() => setActiveTab('vivaconnect')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={Settings} label="Configurações" active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} />
                                    <NavItem collapsed={sidebarCollapsed} icon={History} label="Relatórios (Admin)" active={activeTab === 'history'} onClick={() => { setHistoryAgentFilter(null); setActiveTab('history'); }} />
                                </nav>
                            </>
                        )}
                    </div>

                    <div className={`border-t border-[var(--border)] ${sidebarCollapsed ? 'p-2' : 'p-4'}`}>
                        <div className="space-y-4">
                            <div className={`flex items-center p-2 bg-[var(--bg-card)] rounded-xl border border-[var(--border)] ${sidebarCollapsed ? 'flex-col gap-2' : 'gap-3'}`}>
                                <button
                                    onClick={() => setActiveTab('profile')}
                                    className={`flex items-center gap-3 overflow-hidden text-left rounded-lg -m-1 p-1 transition-all hover:bg-white/5 ${activeTab === 'profile' ? 'ring-1 ring-primary/40' : ''} ${sidebarCollapsed ? 'justify-center' : 'flex-1'}`}
                                    title="Meu perfil"
                                >
                                    {profile?.avatar_url ? (
                                        <img src={profile.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0 border border-[var(--border)]" />
                                    ) : (
                                        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary text-xs shrink-0">
                                            {profile?.full_name?.charAt(0) || 'U'}
                                        </div>
                                    )}
                                    {!sidebarCollapsed && (
                                        <div className="flex-1 overflow-hidden">
                                            <p className="text-[11px] font-bold truncate text-[var(--text-main)]">{profile?.full_name || 'Usuário'}</p>
                                            <p className="text-[9px] text-[var(--text-muted)] uppercase font-bold tracking-wide">{profile?.role || 'Agente'}</p>
                                        </div>
                                    )}
                                </button>
                                <button onClick={handleLogout} className="text-[var(--text-muted)] hover:text-primary transition-all shrink-0" title="Sair">
                                    <LogOut size={16} />
                                </button>
                            </div>

                            <button
                                onClick={() => setIsDarkMode(!isDarkMode)}
                                title={sidebarCollapsed ? (isDarkMode ? 'Modo Claro' : 'Modo Escuro') : undefined}
                                className="sidebar-item group w-full flex items-center justify-center gap-2 border border-dashed border-[var(--border)] py-2 rounded-xl transition-all hover:bg-primary/5 active:scale-95"
                            >
                                {isDarkMode ? (
                                    <>
                                        <Sun size={14} className="text-amber-400 group-hover:scale-110 transition-transform" />
                                        {!sidebarCollapsed && <span className="text-[11px] font-bold uppercase tracking-wider">Modo Claro</span>}
                                    </>
                                ) : (
                                    <>
                                        <Moon size={14} className="text-primary group-hover:scale-110 transition-transform" />
                                        {!sidebarCollapsed && <span className="text-[11px] font-bold uppercase tracking-wider">Modo Escuro</span>}
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </aside>
            )
            }

            {/* Main Content */}
            <main className={`flex-1 min-w-0 min-h-screen bg-[var(--bg-main)] p-8 transition-all overflow-x-clip ${isTvMode ? 'ml-0' : sidebarCollapsed ? 'ml-[76px]' : 'ml-[240px]'}`}>
                {profile?.role === 'admin' && !isTvMode && <IaStatusAlert />}
                {(activeTab === 'dashboard' || activeTab === 'agents' || activeTab === 'history' || activeTab.startsWith('kanban')) && (
                    <header className={`flex justify-between items-start relative ${activeTab === 'kanban' ? 'mb-6 items-center' : 'mb-10'}`}>
                        {activeTab === 'kanban' ? (
                            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-main)] shrink-0">Funil de Leads</h2>
                        ) : (
                        <div>
                            <div className="flex items-center gap-2 text-primary mb-2">
                                <TrendingUp size={14} />
                                <span className="text-[10px] font-bold uppercase tracking-widest">
                                    Dashboard em tempo real
                                </span>
                            </div>
                            <h2 className="text-3xl font-bold tracking-tight mb-2 text-[var(--text-main)]">
                                Visão Geral
                            </h2>
                            <p className="text-[var(--text-muted)] text-sm">
                                Acompanhe a performance completa da conta com insights gerados.
                            </p>
                        </div>
                        )}

                        {activeTab === 'kanban' && !isTvMode && (
                            <div className="flex gap-3 items-center mt-2">
                                <div className="relative group">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)] group-focus-within:text-primary transition-colors" />
                                    <input
                                        type="text"
                                        placeholder="Pesquisar leads..."
                                        value={kanbanSearch}
                                        onChange={(e) => setKanbanSearch(e.target.value)}
                                        className="h-10 w-64 pl-10 pr-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
                                    />
                                </div>
                                <div className="flex h-10 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-1 shadow-sm">
                                    {(['quadro', 'atendimentos'] as const).map(v => (
                                        <button key={v} onClick={() => pickKanbanView(v)}
                                            className={`px-3 rounded-lg text-xs font-semibold transition-colors ${kanbanView === v ? 'bg-primary text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}>
                                            {v === 'quadro' ? 'Quadro' : 'Atendimentos'}
                                        </button>
                                    ))}
                                </div>
                                {/* Filtra a lista de Atendentes (e, sem atendente específico
                                    escolhido, o funil inteiro) por departamento */}
                                <TeamFilter
                                    selectedTeamId={kanbanTeamId}
                                    onTeamChange={(teamId) => { setKanbanTeamId(teamId); setKanbanAssignee('all') }}
                                    label="Departamento"
                                />
                                {/* Filtra o funil inteiro (todas as colunas) por atendente responsável */}
                                <AutoWidthSelect
                                    label=""
                                    value={kanbanAssignee}
                                    onChange={setKanbanAssignee}
                                    placeholder="Todos os Atendentes"
                                    options={[
                                        ...(profile?.id ? [{ value: profile.id, label: 'Apenas os Meus' }] : []),
                                        { value: 'unassigned', label: 'Sem atendente' },
                                        ...kanbanAgentsInTeam.filter(a => a.id !== profile?.id).map(a => ({ value: a.id, label: a.full_name })),
                                    ]}
                                />
                                {/* Filtra o funil por período de entrada no funil (data_entrada) */}
                                <KanbanDateFilter value={kanbanDateRange} onChange={setKanbanDateRange} isDarkMode={isDarkMode} />
                            </div>
                        )}

                        {/* Barra de Agentes/Equipe/Cursos/Data — pertence à Visão Geral (filtra
                            análises de atendimento), nunca teve relação com leads. Escondida no
                            Kanban (2026-09-24) pra não parecer que filtra o funil sem filtrar de
                            verdade — o Kanban tem seus próprios filtros (Atendentes, Data, curso
                            por coluna) acima e dentro de cada coluna. */}
                        {!isTvMode && activeTab !== 'kanban' && (
                            <div className="flex gap-3 items-center mt-2 filter-container relative">
                                {/* Agent Multiselect */}
                                <div className="relative">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsAgentFilterOpen(!isAgentFilterOpen);
                                            setIsDateFilterOpen(false);
                                        }}
                                        className="btn-pill flex items-center gap-2"
                                    >
                                        <Filter size={14} className="text-primary" />
                                        <span className="text-xs">
                                            {selectedAgents.length === 0 || selectedAgents.includes('all') ? 'Todos Agentes' : `${selectedAgents.length} selecionados`}
                                        </span>
                                    </button>

                                    {isAgentFilterOpen && (
                                        <div className="absolute top-full mt-2 left-0 w-48 bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl z-[100] p-2 animate-fade-in">
                                            <div className="max-h-48 overflow-y-auto custom-scrollbar">
                                                <label className="flex items-center gap-2 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors group">
                                                    <input
                                                        type="checkbox"
                                                        className="w-4 h-4 rounded border-[var(--border)] accent-primary cursor-pointer"
                                                        checked={selectedAgents.length === 0 || selectedAgents.includes('all')}
                                                        onChange={() => setSelectedAgents([])}
                                                    />
                                                    <span className="text-xs group-hover:text-primary transition-colors text-[var(--text-main)]">Todos os Agentes</span>
                                                </label>
                                                <div className="h-px bg-[var(--border)] my-1" />
                                                {agentsList.map(agent => (
                                                    <label key={agent} className="flex items-center gap-2 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors group">
                                                        <input
                                                            type="checkbox"
                                                            className="w-4 h-4 rounded border-[var(--border)] accent-primary cursor-pointer"
                                                            checked={selectedAgents.includes(agent)}
                                                            onChange={() => {
                                                                const newAgents = selectedAgents.includes(agent)
                                                                    ? selectedAgents.filter(a => a !== agent)
                                                                    : [...selectedAgents.filter(a => a !== 'all'), agent];
                                                                setSelectedAgents(newAgents);
                                                            }}
                                                        />
                                                        <span className="text-xs group-hover:text-primary transition-colors text-[var(--text-main)]">{agent}</span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Team Filter */}
                                <TeamFilter
                                    selectedTeamId={selectedTeamId}
                                    onTeamChange={setSelectedTeamId}
                                    label="Equipe"
                                />

                                {/* Course Filter (Sponte) */}
                                {availableCourses.length > 0 && (
                                    <div className="relative">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsCourseFilterOpen(!isCourseFilterOpen);
                                                setIsAgentFilterOpen(false);
                                                setIsDateFilterOpen(false);
                                            }}
                                            className="btn-pill flex items-center gap-2"
                                        >
                                            <GraduationCap size={14} className="text-primary" />
                                            <span className="text-xs">
                                                {selectedCourses.length === 0 ? 'Todos Cursos' : `${selectedCourses.length} curso${selectedCourses.length > 1 ? 's' : ''}`}
                                            </span>
                                        </button>

                                        {isCourseFilterOpen && (
                                            <div className="absolute top-full mt-2 right-0 w-72 bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl z-[100] p-2 animate-fade-in">
                                                <div className="max-h-64 overflow-y-auto custom-scrollbar">
                                                    <label className="flex items-center gap-2 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors group">
                                                        <input
                                                            type="checkbox"
                                                            className="w-4 h-4 rounded border-[var(--border)] accent-primary cursor-pointer"
                                                            checked={selectedCourses.length === 0}
                                                            onChange={() => setSelectedCourses([])}
                                                        />
                                                        <span className="text-xs group-hover:text-primary transition-colors text-[var(--text-main)] font-bold">Todos os Cursos</span>
                                                    </label>
                                                    <div className="h-px bg-[var(--border)] my-1" />
                                                    {availableCourses.map(course => (
                                                        <label key={course} className="flex items-center gap-2 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors group">
                                                            <input
                                                                type="checkbox"
                                                                className="w-4 h-4 rounded border-[var(--border)] accent-primary cursor-pointer"
                                                                checked={selectedCourses.includes(course)}
                                                                onChange={() => {
                                                                    setSelectedCourses(prev =>
                                                                        prev.includes(course)
                                                                            ? prev.filter(c => c !== course)
                                                                            : [...prev, course]
                                                                    );
                                                                }}
                                                            />
                                                            <span className="text-xs group-hover:text-primary transition-colors text-[var(--text-main)] leading-tight">{course}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                                {selectedCourses.length > 0 && (
                                                    <div className="border-t border-[var(--border)] mt-1 pt-1">
                                                        <button
                                                            onClick={() => setSelectedCourses([])}
                                                            className="w-full text-center text-[10px] text-[var(--text-muted)] hover:text-primary py-1.5 transition-colors"
                                                        >
                                                            Limpar seleção
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Date Presets Dropdown */}
                                <div className="relative">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsDateFilterOpen(!isDateFilterOpen);
                                            setIsAgentFilterOpen(false);
                                        }}
                                        className="btn-pill flex items-center gap-2"
                                    >
                                        <Calendar size={14} className="text-primary" />
                                        <span className="text-xs">
                                            {(() => {
                                                if (!dateRange.start) return 'Período';
                                                const s = new Date(dateRange.start + 'T00:00:00');
                                                const e = dateRange.end ? new Date(dateRange.end + 'T00:00:00') : null;
                                                if (e) {
                                                    const lastOfMonth = new Date(s.getFullYear(), s.getMonth() + 1, 0);
                                                    if (s.getDate() === 1 && e.getDate() === lastOfMonth.getDate() && e.getMonth() === s.getMonth()) {
                                                        return s.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('. de ', '/').replace('.', '');
                                                    }
                                                }
                                                return `Desde ${s.toLocaleDateString('pt-BR')}`;
                                            })()}
                                        </span>
                                    </button>

                                    {isDateFilterOpen && (
                                        <div className="absolute top-full mt-2 right-0 w-72 bg-[#0D1117] border border-[#30363D] rounded-xl shadow-2xl z-[100] overflow-hidden animate-fade-in">
                                            {/* Quick presets */}
                                            <div className="p-2 border-b border-[#30363D] grid grid-cols-3 gap-1">
                                                {['today', 'week', 'month', 'semester', 'year'].map(p => (
                                                    <button
                                                        key={p}
                                                        onClick={() => { setDatePreset(p); setIsDateFilterOpen(false); }}
                                                        className="p-2 text-[10px] font-bold uppercase tracking-wider text-[#8B949E] hover:text-white hover:bg-white/5 rounded-lg transition-all text-center"
                                                    >
                                                        {p === 'today' ? 'Hoje' : p === 'week' ? 'Semana' : p === 'month' ? 'Mês' : p === 'semester' ? 'Semestre' : 'Ano'}
                                                    </button>
                                                ))}
                                                <button
                                                    onClick={() => { setDateRange({ start: '', end: '' }); setIsDateFilterOpen(false); }}
                                                    className="p-2 text-[10px] font-bold uppercase tracking-wider text-red-400 hover:bg-red-400/10 rounded-lg transition-all text-center"
                                                >
                                                    Limpar
                                                </button>
                                            </div>

                                            {/* Month shortcuts */}
                                            {(() => {
                                                const now = new Date();
                                                const curYear = now.getFullYear();
                                                const curMonth = now.getMonth(); // 0-indexed
                                                const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
                                                const activeMonthStart = dateRange.start ? dateRange.start : '';

                                                return (
                                                    <>
                                                        <div className="px-3 pt-3 pb-1">
                                                            <p className="text-[9px] font-bold text-[#8B949E] uppercase tracking-widest">{curYear}</p>
                                                        </div>
                                                        <div className="px-2 pb-2 grid grid-cols-6 gap-1">
                                                            {monthNames.map((name, i) => {
                                                                const firstDay = `${curYear}-${String(i + 1).padStart(2, '0')}-01`;
                                                                const lastDayDate = new Date(curYear, i + 1, 0);
                                                                const lastDay = `${curYear}-${String(i + 1).padStart(2, '0')}-${String(lastDayDate.getDate()).padStart(2, '0')}`;
                                                                const isActive = activeMonthStart === firstDay;
                                                                const isCurrent = i === curMonth;
                                                                const isFuture = i > curMonth;

                                                                return (
                                                                    <button
                                                                        key={i}
                                                                        disabled={isFuture}
                                                                        onClick={() => {
                                                                            setDateRange({ start: firstDay, end: lastDay });
                                                                            setIsDateFilterOpen(false);
                                                                        }}
                                                                        className={`py-1.5 text-[10px] font-bold rounded-lg transition-all text-center
                                                                        ${isActive ? 'bg-primary text-white shadow-lg shadow-primary/30' :
                                                                                isCurrent ? 'border border-primary/40 text-primary hover:bg-primary/10' :
                                                                                    isFuture ? 'text-[#30363D] cursor-not-allowed' :
                                                                                        'text-[#8B949E] hover:text-white hover:bg-white/5'}`}
                                                                    >
                                                                        {name}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>

                                                        {/* Previous year shortcut */}
                                                        <div className="px-3 pt-1 pb-1 border-t border-[var(--border)]/50">
                                                            <p className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-widest">{curYear - 1}</p>
                                                        </div>
                                                        <div className="px-2 pb-3 grid grid-cols-6 gap-1">
                                                            {monthNames.map((name, i) => {
                                                                const prevYear = curYear - 1;
                                                                const firstDay = `${prevYear}-${String(i + 1).padStart(2, '0')}-01`;
                                                                const lastDayDate = new Date(prevYear, i + 1, 0);
                                                                const lastDay = `${prevYear}-${String(i + 1).padStart(2, '0')}-${String(lastDayDate.getDate()).padStart(2, '0')}`;
                                                                const isActive = activeMonthStart === firstDay;
                                                                return (
                                                                    <button
                                                                        key={i}
                                                                        onClick={() => {
                                                                            setDateRange({ start: firstDay, end: lastDay });
                                                                            setIsDateFilterOpen(false);
                                                                        }}
                                                                        className={`py-1.5 text-[10px] font-bold rounded-lg transition-all text-center
                                                                        ${isActive ? 'bg-primary text-white shadow-lg shadow-primary/30' :
                                                                                'text-[#8B949E] hover:text-white hover:bg-white/5'}`}
                                                                    >
                                                                        {name}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </>
                                                );
                                            })()}

                                            {/* Manual date range */}
                                            <div className="p-3 border-t border-[#30363D] space-y-2">
                                                <p className="text-[9px] font-bold text-[#8B949E] uppercase tracking-widest">Personalizado</p>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="flex flex-col gap-1">
                                                        <span className="text-[9px] text-[var(--text-muted)] pl-1">Início</span>
                                                        <input
                                                            type="date"
                                                            className={`bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-lg p-1.5 text-xs focus:outline-none focus:border-primary text-[var(--text-main)] ${isDarkMode ? '[color-scheme:dark]' : '[color-scheme:light]'}`}
                                                            value={dateRange.start}
                                                            onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1">
                                                        <span className="text-[9px] text-[var(--text-muted)] pl-1">Fim</span>
                                                        <input
                                                            type="date"
                                                            className={`bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-lg p-1.5 text-xs focus:outline-none focus:border-primary text-[var(--text-main)] ${isDarkMode ? '[color-scheme:dark]' : '[color-scheme:light]'}`}
                                                            value={dateRange.end}
                                                            onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                            </div>
                        )}
                    </header>
                )}

                {/* Dashboard View */}
                {activeTab === 'dashboard' && (
                    <div className="space-y-8 animate-fade-in">
                        {/* Stat cards (3) + 2 compact Goal Gauges */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 items-stretch">
                            <StatCard icon={MessageSquare} title="Total Atendimentos" value={filteredData.length > 0 ? filteredData.length.toLocaleString() : "0"} subtext="Baseado em dados reais" />
                            <StatCard icon={Award} title="Score Qualidade" value={avgScore} subtext={`Média de ${validData.length.toLocaleString()} atend. avaliados`} />
                            <StatCard icon={Target} title="Média de Conversão" value={`${conversionRate.toFixed(1)}%`} subtext={`${matriculasConvertidas} matrículas de atendimento · Obj: 15%`} />

                            {/* 2 compact gauges */}
                            <div className="glass-card p-4 flex flex-col items-center justify-center">
                                <p className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-widest mb-1">{isMultiMonth ? 'Média Mensal' : 'Meta Mensal'}</p>
                                <ArcGauge
                                    percent={monthTarget > 0 ? (monthAchieved / monthTarget) * 100 : 0}
                                    label={monthTarget > 0 ? `${isMultiMonth ? 'Média' : 'Meta'}: ${monthTarget.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}` : 'Sem meta definida'}
                                    achieved={monthAchieved}
                                    target={monthTarget}
                                    color="#5551FF"
                                    size={130}
                                />
                            </div>
                            <div className="glass-card p-4 flex flex-col items-center justify-center">
                                <p className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-widest mb-1">{spansBothSemesters ? 'Meta Anual' : `Meta ${selectedSemester}º Semestre`}</p>
                                <ArcGauge
                                    percent={semTarget > 0 ? (semAchieved / semTarget) * 100 : 0}
                                    label={semTarget > 0 ? `Meta: ${semTarget.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}` : 'Sem meta definida'}
                                    achieved={semAchieved}
                                    target={semTarget}
                                    color="#00D4AA"
                                    size={130}
                                />
                            </div>
                        </div>

                        {/* Row 2: Performance do Período + Radar */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <div className="glass-card p-8 flex flex-col">
                                <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest mb-6">Performance do Período</h3>
                                <div className="flex-1 min-h-[380px] relative">
                                    {/* Custom bar chart with agent photos */}
                                    {(() => {
                                        const chartData = conversionChartData.slice(0, 10);
                                        const agentPhotoMap: Record<string, string | null | undefined> = {};
                                        agentProfilesList.forEach((p: any) => { agentPhotoMap[p.name] = avatarPorNome?.[p.name] ?? p.photo_url; });
                                        const SCALE_H = 300; // altura em px da régua 0–10
                                        const TOP_PAD = 44; // espaço para a foto da barra de nota 10
                                        const TARGET = 8;
                                        const px = (v: number) => (Math.min(Math.max(v, 0), 10) / 10) * SCALE_H;

                                        return (
                                            <div className="h-full flex flex-col">
                                                <div className="flex gap-2 relative" style={{ height: SCALE_H + TOP_PAD }}>
                                                    {/* Eixo Y 0–10 */}
                                                    <div className="relative w-6 shrink-0">
                                                        {[0, 2, 4, 6, 8, 10].map(v => (
                                                            <span key={v} className="absolute right-0 text-[10px] text-[var(--text-muted)] tabular-nums leading-none"
                                                                style={{ bottom: px(v) - 5 }}>{v}</span>
                                                        ))}
                                                    </div>
                                                    <div className="relative flex-1">
                                                        {/* Linhas de grade */}
                                                        {[0, 2, 4, 6, 8, 10].map(v => (
                                                            <div key={v} className="absolute left-0 right-0 border-t border-white/[0.07]" style={{ bottom: px(v) }} />
                                                        ))}
                                                        {/* Meta */}
                                                        <div className="absolute left-0 right-0 border-t-2 border-dashed border-white/30" style={{ bottom: px(TARGET) }}>
                                                            <span className="absolute right-0 -top-4 text-[9px] font-bold text-white/50 uppercase tracking-widest">Meta {TARGET}</span>
                                                        </div>
                                                        <div className="absolute inset-0 flex items-end gap-2 px-2">
                                                    {chartData.map((d: any, i: number) => {
                                                        const color = agentColor(d.name);
                                                        const onTarget = d.value >= TARGET;
                                                        const shortName = d.name?.split(' ')[0] ?? '';
                                                        const isAdmin = profile?.role === 'admin';
                                                        return (
                                                            <button
                                                                key={i}
                                                                type="button"
                                                                disabled={!isAdmin}
                                                                onClick={() => {
                                                                    setHistoryAgentFilter(d.name);
                                                                    setActiveTab('history');
                                                                }}
                                                                title={isAdmin ? `Ver atendimentos de ${d.name}` : undefined}
                                                                className={`flex-1 relative flex flex-col items-center justify-end gap-1 bg-transparent border-0 p-0 ${isAdmin ? 'cursor-pointer group' : 'cursor-default'}`}
                                                            >
                                                                {/* Photo above bar */}
                                                                <AgentAvatar
                                                                    name={d.name}
                                                                    photoUrl={agentPhotoMap[d.name]}
                                                                    size={32}
                                                                    className={`ring-2 ${onTarget ? 'ring-[#00D4AA]' : 'ring-[#FFB347]'} ${isAdmin ? 'transition-transform group-hover:scale-110' : ''}`}
                                                                />
                                                                {/* Bar */}
                                                                <div
                                                                    className={`w-full rounded-t-lg relative flex items-center justify-center transition-all duration-700 ${isAdmin ? 'group-hover:brightness-110' : ''}`}
                                                                    style={{
                                                                        height: px(d.value),
                                                                        background: onTarget
                                                                            ? `linear-gradient(to top, ${color}99, ${color})`
                                                                            : `linear-gradient(to top, ${color}66, ${color}99)`,
                                                                        minHeight: 4
                                                                    }}
                                                                >
                                                                    <span className="text-[var(--text-main)] font-black text-xs drop-shadow">{d.value.toFixed(1)}</span>
                                                                </div>
                                                                {/* Name */}
                                                                <span className={`absolute top-full mt-2 text-[10px] text-[var(--text-muted)] truncate w-full text-center ${isAdmin ? 'group-hover:text-primary' : ''}`}>{shortName}</span>
                                                            </button>
                                                        );
                                                    })}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div style={{ height: 28 }} />
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>

                            <div className="glass-card p-6 flex flex-col">
                                <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest mb-2">Performance Qualitativa Geral</h3>
                                <div className="h-[440px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RadarChart data={globalRadarData} outerRadius="88%" cx="50%" cy="50%">
                                            <PolarGrid stroke="var(--border)" strokeOpacity={0.6} />
                                            <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-muted)', fontSize: 13, fontWeight: 600 }} />
                                            <PolarRadiusAxis domain={[0, 10]} axisLine={false} tick={false} />
                                            <Radar name="Score Médio" dataKey="A" stroke="#5551FF" fill="#5551FF" fillOpacity={0.3} strokeWidth={2.5} />
                                            <Tooltip
                                                contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px' }}
                                                itemStyle={{ color: 'var(--text-main)' }}
                                                labelStyle={{ color: 'var(--text-main)', fontWeight: 'bold' }}
                                                formatter={(v: any) => [v, 'Score']}
                                            />
                                        </RadarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* Row 3: Daily Volume + Evolução Mensal (trocado) */}
                        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                            <div className="lg:col-span-3 glass-card p-8">
                                <h3 className="text-xs font-bold text-[#8B949E] uppercase tracking-widest mb-6">Tendência de Volume Diário</h3>
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={dailyData}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                                            <XAxis
                                                dataKey="name"
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fill: '#8B949E', fontSize: 9 }}
                                                interval={dailyData.length > 60 ? Math.floor(dailyData.length / 20) : dailyData.length > 30 ? 1 : 0}
                                            />
                                            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8B949E', fontSize: 10 }} />
                                            <Tooltip contentStyle={{ background: '#0D1117', border: '1px solid #30363D', borderRadius: '12px' }} />
                                            <Line type="monotone" dataKey="value" stroke="#5551FF" strokeWidth={2} dot={dailyData.length < 40} activeDot={{ r: 5 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                            {/* Evolução Mensal agora em Row 3 */}
                            <div className="lg:col-span-2 glass-card p-8">
                                <h3 className="text-xs font-bold text-[#8B949E] uppercase tracking-widest mb-4">Evolução Mensal por Agente</h3>
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={monthlyEvolution.data}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                                            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8B949E', fontSize: 10 }} />
                                            <YAxis domain={[0, 10]} axisLine={false} tickLine={false} tick={{ fill: '#8B949E', fontSize: 10 }} />
                                            <Tooltip contentStyle={{ background: '#0D1117', border: '1px solid #30363D', borderRadius: '12px' }} />
                                            <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '8px' }} />
                                            {monthlyEvolution.agents.map((agent) => (
                                                <Line key={agent} type="monotone" dataKey={agent} stroke={agentColor(agent)} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                                            ))}
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* Row 5: Pie Chart + Recent Analysis */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            <div className="lg:col-span-1 glass-card p-8">
                                <h3 className="text-xs font-bold text-[#8B949E] uppercase tracking-widest">Distribuição por Agente</h3>
                                <p className="text-[10px] text-[#6B7280] mb-6">
                                    {validData.length} de {filteredData.length} atendimentos avaliados
                                    {filteredData.length > validData.length && ` — ${filteredData.length - validData.length} sem nota válida (sem interação real ou ainda não analisados)`}
                                </p>
                                <div className="h-64">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={agentVolumeData}
                                                dataKey="value"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius="50%"
                                                outerRadius="75%"
                                                paddingAngle={3}
                                                label={({ name, percent }) => `${name.split(' ')[0]} ${(percent * 100).toFixed(0)}%`}
                                                labelLine={false}
                                            >
                                                {agentVolumeData.map((_: any, i: number) => <Cell key={i} fill={agentColor(_.name)} />)}
                                            </Pie>
                                            <Tooltip
                                                contentStyle={{ background: '#0D1117', border: '1px solid #30363D', borderRadius: '12px' }}
                                                itemStyle={{ color: '#fff' }}
                                                labelStyle={{ color: '#fff', fontWeight: 'bold' }}
                                                formatter={(v: any) => [`${v} atend.`, '']}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="lg:col-span-2 glass-card p-8">
                                <div className="flex justify-between items-center mb-8">
                                    <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest">Últimas Análises Detalhadas</h3>
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={() => setActiveTab('history')}
                                            className="text-[10px] font-bold text-primary hover:text-white transition-colors uppercase tracking-widest flex items-center gap-1"
                                        >
                                            Ver Tudo <ChevronRight size={12} />
                                        </button>
                                        <div className="pill-indicator">
                                            <span>{filteredData.length} registros</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-3 overflow-y-auto max-h-[350px] pr-2 custom-scrollbar">
                                    {filteredData.length > 0 ? filteredData.slice(0, 15).map((item, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => {
                                                const liveItem = analysisData.find(d => d.protocol === item.protocol);
                                                setSelectedAnalysis(liveItem || item);
                                            }}
                                            className="w-full flex justify-between items-center p-4 bg-[var(--bg-card-hover)] rounded-xl border border-[var(--border)] hover:border-primary/50 hover:bg-[var(--bg-card)] transition-all group"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-all">
                                                    <MessageSquare size={16} className="text-primary" />
                                                </div>
                                                <div className="text-left">
                                                    <p className="font-bold text-sm text-[var(--text-main)] group-hover:text-primary transition-colors">{item.contact}</p>
                                                    <p className="text-[10px] text-[var(--text-muted)] font-medium">{item.agent} • {new Date(item.date).toLocaleDateString()}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <span className={`text-sm font-black ${item.status === 'invalidated' ? 'text-[var(--text-muted)] line-through' : item.finalScore > 7 ? 'text-success-text' : 'text-warning'}`}>
                                                    {item.status === 'invalidated' ? '---' : item.finalScore}
                                                </span>
                                                <p className="text-[9px] text-[var(--text-muted)] uppercase font-bold tracking-widest">Score IA</p>
                                            </div>

                                        </button>
                                    )) : (
                                        <div className="text-center py-10">
                                            <p className="text-[#8B949E] text-xs">Nenhum dado processado por enquanto.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                {/* Agent Admin View (Admin) */}
                {activeTab === 'agents' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <AgentAdmin isAdmin={profile?.role === 'admin'} analysisData={filteredData} selectedAgents={selectedAgents} selectedTeamId={selectedTeamId} />
                    </div>
                )}

                {/* Teams Admin View (Admin) */}
                {activeTab === 'teams' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <TeamsAdmin isAdmin={profile?.role === 'admin'} />
                    </div>
                )}

                {/* Agent Performance View (Agent) */}
                {activeTab === 'performance' && profile?.role === 'agent' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        {/* profile.avatar_url é a foto que a própria agente subiu em "Meu Perfil" (self-service,
                            projeto Supabase atual) — é a mesma que já aparece no avatar da sidebar. O fallback pra
                            agent_profiles.photo_url só entra se ela nunca fez upload; esse campo é uma curadoria
                            antiga feita por admin e, pra pelo menos Thayanne, ainda aponta pro Supabase de ANTES
                            da migração (domínio znypfroagfwohqeyxyqv, não jsswkmybkgoxpncnxgdd). */}
                        <AgentProfile name={profile.full_name} data={analysisData} photoUrl={profile.avatar_url ?? agentProfilesList.find(p => p.name === profile.full_name)?.photo_url} />
                    </div>
                )}

                {/* Goals/Metas Tab */}
                {activeTab === 'goals' && (
                    <div className="animate-fade-in">
                        <GoalsPage isAdmin={profile?.role === 'admin'} />
                    </div>
                )}

                {/* Uploads Tab */}
                {activeTab === 'uploads' && (
                    <div className="space-y-8 animate-fade-in max-w-5xl mx-auto py-10">
                        <div className="text-center mb-10">
                            <h2 className="text-3xl font-black text-white tracking-tighter mb-2">Sincronização de Dados</h2>
                            <p className="text-[#8B949E] text-sm">Gerencie seus arquivos CSV do Widechat e acompanhe o histórico de importações.</p>
                        </div>

                        {/* Reprocess button — moved from header */}
                        {profile?.role === 'admin' && (
                            <div className="glass-card p-6 flex items-center justify-between">
                                <div>
                                    <p className="font-bold text-white text-sm">Reprocessar Scores com IA</p>
                                    <p className="text-[#8B949E] text-xs mt-1">Recalcula todas as análises com os critérios mais recentes.</p>
                                </div>
                                <button
                                    onClick={async () => {
                                        setIsRefreshing(true);
                                        setRefreshProgress({ current: 0, total: 0 });
                                        await reprocessAllAnalyses(async (curr, tot) => {
                                            setRefreshProgress({ current: curr, total: tot });
                                            if (curr % 20 === 0 || curr === tot) await fetchData();
                                        });
                                        await fetchData();
                                        setIsRefreshing(false);
                                        setRefreshProgress({ current: 0, total: 0 });
                                        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
                                    }}
                                    disabled={isRefreshing}
                                    className="btn-primary flex items-center gap-2 flex-shrink-0"
                                >
                                    {isRefreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCcw size={14} />}
                                    {isRefreshing ? `Reprocessando (${refreshProgress.current}/${refreshProgress.total})...` : 'Atualizar Tudo'}
                                </button>
                            </div>
                        )}

                        <div className="glass-card p-10">
                            <CSVUploader
                                onDataLoaded={(data) => {
                                    setAnalysisData(data);
                                    fetchUploadLogs();
                                    setActiveTab('dashboard'); // Redirect to dash after upload
                                }}
                                uploaderId={profile?.id}
                            />
                        </div>

                        {profile?.role === 'admin' && (
                            <div className="glass-card p-8">
                                <div className="flex items-center gap-3 mb-10">
                                    <div className="p-2 bg-primary/10 rounded-lg">
                                        <History size={20} className="text-primary" />
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-white tracking-tight">Histórico de Importações</h3>
                                        <p className="text-[10px] text-[#8B949E] uppercase tracking-widest font-bold">Registro de envios por administrador</p>
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="text-[#8B949E] border-b border-[#30363D]">
                                                <th className="pb-6 font-bold uppercase text-[10px] tracking-widest px-4">Arquivo</th>
                                                <th className="pb-6 font-bold uppercase text-[10px] tracking-widest px-4">Responsável</th>
                                                <th className="pb-6 font-bold uppercase text-[10px] tracking-widest px-4 text-center">Volume</th>
                                                <th className="pb-6 font-bold uppercase text-[10px] tracking-widest px-4 text-center">Sincronizado em</th>
                                                <th className="pb-6 font-bold uppercase text-[10px] tracking-widest px-4 text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#30363D]">
                                            {uploadLogs.length > 0 ? uploadLogs.map((log, i) => (
                                                <tr key={i} className="hover:bg-white/[0.02] transition-colors group">
                                                    <td className="py-6 px-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded bg-[#161B22] border border-[#30363D] flex items-center justify-center text-[#8B949E] group-hover:text-primary transition-colors">
                                                                <FileText size={14} />
                                                            </div>
                                                            <span className="font-bold text-xs text-[#C9D1D9] group-hover:text-white transition-colors">{log.filename}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-6 px-4">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-6 h-6 rounded-full bg-primary/20 text-[9px] font-bold flex items-center justify-center text-primary uppercase border border-primary/20">
                                                                {log.profiles?.full_name?.charAt(0)}
                                                            </div>
                                                            <span className="text-xs text-[#8B949E] font-medium">{log.profiles?.full_name || 'Desconhecido'}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-6 px-4 text-center text-xs text-[#8B949E] font-mono">{log.record_count} registros</td>
                                                    <td className="py-6 px-4 text-center text-xs text-[#8B949E] font-mono whitespace-nowrap">
                                                        {new Date(log.created_at).toLocaleString('pt-BR')}
                                                    </td>
                                                    <td className="py-6 px-4 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button
                                                                onClick={() => {
                                                                    setActiveTab('uploads');
                                                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                                                }}
                                                                className="p-2 rounded-lg bg-[#161B22] border border-[#30363D] text-[#8B949E] hover:text-primary hover:border-primary/50 transition-all"
                                                                title="Atualizar arquivo"
                                                            >
                                                                <RefreshCcw size={14} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDeleteLog(log.id)}
                                                                className="p-2 rounded-lg bg-[#161B22] border border-[#30363D] text-[#8B949E] hover:text-danger hover:border-danger/50 transition-all"
                                                                title="Apagar importação"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan={4} className="py-20 text-center">
                                                        <div className="flex flex-col items-center gap-4 opacity-30">
                                                            <History size={48} />
                                                            <p className="text-xs font-bold uppercase tracking-widest">Nenhum histórico encontrado</p>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {/* Knowledge Base View */}
                {activeTab === 'knowledge' && (
                    <div className="animate-fade-in">
                        <KnowledgeBase profile={profile} />
                    </div>
                )}

                {/* IA de Atendimento (VivaConnect) */}
                {activeTab === 'ai-agent' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <AiAgentSettings />
                    </div>
                )}

                {activeTab === 'site' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <SitePainel />
                    </div>
                )}

                {activeTab === 'polos' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <PolosPainel />
                    </div>
                )}

                {activeTab === 'indique' && ehComercial && (
                    <div className="animate-fade-in">
                        <IndiquePainel podeAplicar={profile?.role === 'admin'} />
                    </div>
                )}

                {activeTab === 'candidatos' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <CandidatosPainel />
                    </div>
                )}

                {activeTab === 'portal-banners' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <PortalBannersAdmin />
                    </div>
                )}

                {activeTab === 'financeiro' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <FinanceiroPainel />
                    </div>
                )}

                {activeTab === 'projeto' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <ProjetoPainel />
                    </div>
                )}

                {activeTab === 'tutor-virtual' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <TutorVirtualSettings />
                    </div>
                )}

                {activeTab === 'ticket-queues' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <TicketQueuesSettings />
                    </div>
                )}

                {/* Integrações (chaves de API no Vault) */}
                {activeTab === 'integrations' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <IntegrationsSettings onNavigate={setActiveTab} />
                    </div>
                )}

                {/* VivaConnect (Z-PRO) */}
                {activeTab === 'vivaconnect' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <VivaConnectSettings />
                    </div>
                )}

                {/* Meu Perfil — cada usuário edita os próprios dados */}
                {activeTab === 'profile' && (
                    <div className="animate-fade-in">
                        <MyProfile
                            profile={profile}
                            onUpdated={() => { if (session?.user?.id) fetchProfile(session.user.id); }}
                        />
                    </div>
                )}

                {/* History/Reports View */}
                {activeTab === 'history' && (
                    <div className="animate-fade-in">
                        <HistoryLog
                            data={dateFilteredData}
                            onSelect={(analysis) => setSelectedAnalysis(analysis)}
                            onRefresh={fetchData}
                            initialAgent={historyAgentFilter}
                        />
                    </div>
                )}

                {/* User management tab */}
                {activeTab === 'users' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <UserManagement />
                    </div>
                )}

                {/* Kanban/Leads View — cabeçalho fica no <header> acima (fixo na largura da página);
                    só as colunas do KanbanBoard rolam na horizontal. */}
                {activeTab === 'kanban' && (
                    <div className="animate-fade-in min-w-0">
                        {kanbanTeamId && kanbanTeamId === secretariaTeamId ? <SecretariaBoard /> : kanbanView === 'atendimentos' ? (
                            <AtendimentosView
                                searchTerm={kanbanSearch}
                                assigneeFilter={kanbanAssignee}
                                teamAgentIds={kanbanTeamAgentIds}
                            />
                        ) : (
                        <KanbanBoard
                            searchTerm={kanbanSearch}
                            assigneeFilter={kanbanAssignee}
                            dateRange={kanbanDateRange}
                            teamAgentIds={kanbanTeamAgentIds}
                        />
                        )}
                    </div>
                )}

                {/* Kanban Management Views */}
                {activeTab === 'kanban-courses' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <CourseManagement />
                    </div>
                )}

                {activeTab === 'kanban-sources' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <LeadSourceManagement />
                    </div>
                )}

                {activeTab === 'kanban-reasons' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <LossReasonManagement />
                    </div>
                )}

                {activeTab === 'kanban-quick-replies' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <QuickRepliesPage />
                    </div>
                )}

                {activeTab === 'kanban-audit' && profile?.role === 'admin' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <AuditLogPage />
                    </div>
                )}

                {activeTab === 'kanban-tma' && profile?.role === 'admin' && (
                    <div className="animate-fade-in max-w-6xl mx-auto py-6">
                        <TmaSettingsManagement />
                    </div>
                )}

                {/* Avaliação CPA — staff only; não aparece no Portal do Aluno (uso interno até liberar) */}
                {activeTab === 'cpa' && (profile?.role === 'admin' || profile?.role === 'agent') && (
                    <div className="animate-fade-in">
                        <CpaAdmin />
                    </div>
                )}

                {/* Tickets — staff only (alunos usam /atendimento) */}
                {activeTab === 'tickets' && (profile?.role === 'admin' || profile?.role === 'agent' || isTicketRole) && (
                    <div className="animate-fade-in">
                        <TicketDashboard isDarkMode={isDarkMode} />
                    </div>
                )}

                {/* Matrículas — integração Sponte CRM */}
                {activeTab === 'matriculas' && ehComercial && (
                    <div className="animate-fade-in">
                        <SponteDashboard isAdmin={profile?.role === 'admin'} />
                    </div>
                )}

                {activeTab === 'recepcao' && podeRecepcao && profile && (
                    <div className="animate-fade-in">
                        <RecepcaoPage userId={profile.id} role={profile.role} />
                    </div>
                )}

                {activeTab === 'prontuario' && podeProntuario && (
                    <div className="animate-fade-in">
                        <ProntuarioAluno alvo={alvoProntuario} />
                    </div>
                )}

                {activeTab === 'academico' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <AcademicoGestao onAbrirAluno={id => { setAlvoProntuario({ id, aba: 'resumo', n: Date.now() }); setActiveTab('prontuario'); }} />
                    </div>
                )}

                {activeTab === 'ava-gestao' && podeAva && (
                    <div className="animate-fade-in">
                        <AvaGestao />
                    </div>
                )}

                {activeTab === 'inadimplencia' && podeInadimplencia && (
                    <div className="animate-fade-in">
                        <InadimplenciaTabs />
                    </div>
                )}

                {/* Campanhas — integração Meta Ads */}
                {activeTab === 'campanhas' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        <CampaignsDashboard isAdmin={profile?.role === 'admin'} />
                    </div>
                )}

                {/* Marketing > Formulários */}
                {activeTab === 'marketing-forms' && profile?.role === 'admin' && (
                    <div className="animate-fade-in">
                        {marketingFormEditId != null ? (
                            <MarketingFormBuilder id={marketingFormEditId} onBack={() => setMarketingFormEditId(null)} />
                        ) : marketingFormSubmissionsId != null ? (
                            <MarketingFormSubmissions formId={marketingFormSubmissionsId} onBack={() => setMarketingFormSubmissionsId(null)} />
                        ) : (
                            <MarketingFormsList onEdit={(id) => setMarketingFormEditId(id)} onViewSubmissions={(id) => setMarketingFormSubmissionsId(id)} />
                        )}
                    </div>
                )}

                {/* Follow-ups & Tarefas */}
                {activeTab === 'followups' && ehComercial && (
                    <div className="animate-fade-in">
                        <FollowupsPage profile={profile} />
                    </div>
                )}

            </main>
            {podeProntuario && (
                <BuscaAlunoGlobal aberta={buscaAlunoAberta} onFechar={() => setBuscaAlunoAberta(false)}
                    onAbrir={(id, aba) => { setAlvoProntuario({ id, aba, n: Date.now() }); setActiveTab('prontuario'); }} />
            )}
            {/* FAB fora do <main> e do wrapper .animate-fade-in — esse wrapper tem transform
                (animação), o que quebra position:fixed (o botão ficava ancorado no fim do
                conteúdo, fora da tela). */}
            {activeTab === 'kanban' && <CreateLeadFab />}
            {
                selectedAnalysis && (
                    <AnalysisDetail
                        analysis={analysisData.find(d => d.protocol === selectedAnalysis.protocol) || selectedAnalysis}
                        onClose={() => setSelectedAnalysis(null)}
                        onNext={handleNext}
                        onPrevious={handlePrevious}
                        onStatusUpdate={updateAnalysisStatus}
                        onScoreUpdate={updateAnalysisScores}
                        hasNext={filteredData.findIndex(d => d.protocol === selectedAnalysis.protocol) < filteredData.length - 1}
                        hasPrevious={filteredData.findIndex(d => d.protocol === selectedAnalysis.protocol) > 0}
                    />

                )

            }
        </div >
    );
}

const FullApp = () => {
    const [session, setSession] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    // null = ainda não checou; troca obrigatória de senha (admin criou a conta ou resetou a
    // senha — pedido do usuário 02/10, ver ForceChangePassword.tsx)
    const [mustChangePassword, setMustChangePassword] = useState<boolean | null>(null);
    const [isDarkMode, setIsDarkMode] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved ? saved === 'dark' : true;
    });

    useEffect(() => {
        if (isDarkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [isDarkMode]);

    useEffect(() => {
        // Timeout de segurança: se getSession() travar (Supabase down), libera a tela em 6s
        const timeout = setTimeout(() => setLoading(false), 6000);

        supabase.auth.getSession().then(({ data: { session } }) => {
            clearTimeout(timeout);
            setSession(session);
            setLoading(false);
        }).catch(() => {
            clearTimeout(timeout);
            setLoading(false);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
        });

        return () => { clearTimeout(timeout); subscription.unsubscribe(); };
    }, []);

    // checa a troca obrigatória de senha assim que loga (ou troca de usuário) — null de volta
    // no logout, pra não "vazar" o estado de um usuário pro próximo que logar neste navegador
    useEffect(() => {
        const uid = session?.user?.id;
        if (!uid) { setMustChangePassword(null); return; }
        let ativo = true;
        supabase.from('profiles').select('must_change_password').eq('id', uid).maybeSingle()
            .then(({ data }) => { if (ativo) setMustChangePassword(!!data?.must_change_password); });
        return () => { ativo = false; };
    }, [session?.user?.id]);

    if (loading) return (
        <div className="min-h-screen bg-[var(--bg-main)] flex flex-col items-center justify-center gap-8">
            <img src="/ficv-simbolo.png" alt="FICV" className="ficv-pulso h-28 w-auto select-none" draggable={false} />
            <div className="text-center group">
                <h2 className="text-[var(--text-main)] text-xl font-bold tracking-[0.2em] mb-3 group-hover:scale-105 transition-transform">CONNECT FICV</h2>
                <div className="flex items-center gap-2 justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
                </div>
                <p className="text-[var(--text-muted)] text-[10px] font-bold tracking-[0.4em] mt-4 uppercase">Initializing AI Engine</p>
            </div>
        </div>
    );


    if (!session) return <Login />;

    // ainda checando must_change_password (select rápido, 1 linha) — evita o flash do App
    // inteiro antes de decidir se mostra o gate
    if (mustChangePassword === null) return (
        <div className="min-h-screen bg-[var(--bg-main)] flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
    );

    if (mustChangePassword) return <ForceChangePassword userId={session.user.id} onDone={() => setMustChangePassword(false)} />;

    return (
        <QueryClientProvider client={queryClient}>
            <App session={session} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} />
            <Toaster position="top-right" richColors theme={isDarkMode ? 'dark' : 'light'} />
            <MatriculaConfetti />
        </QueryClientProvider>
    );
};

export default FullApp;
