import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/lib/auth";
import { AppLayout } from "@/components/layout/AppLayout";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AdminRoute } from "@/components/layout/AdminRoute";
import Login from "@/pages/Login";
import Integrations from "@/pages/Integrations";
import Users from "@/pages/Users";
import Teams from "@/pages/Teams";
import Profile from "@/pages/Profile";
import ListaEspera from "@/pages/ListaEspera";
import ListaEsperaDashboard from "@/pages/ListaEsperaDashboard";
import CapacidadeTurmas from "@/pages/CapacidadeTurmas";
import Transferencias from "@/pages/Transferencias";
import ListaEsperaForm from "@/pages/ListaEsperaForm";
import RelatorioDiretoria from "@/pages/RelatorioDiretoria";
import Agenda from "@/pages/Agenda";
import AgendaConfiguracao from "@/pages/AgendaConfiguracao";
import Responsaveis from "@/pages/Responsaveis";
import PortalConvite from "@/pages/portal/PortalConvite";
import PortalHome from "@/pages/portal/PortalHome";
import PortalAgendar from "@/pages/portal/PortalAgendar";
import PortalConversa from "@/pages/portal/PortalConversa";
import { StaffRoute } from "@/components/layout/StaffRoute";
import { PortalLayout } from "@/components/layout/PortalLayout";

export default function App() {
    return (
        <AuthProvider>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/portal/convite/:token" element={<PortalConvite />} />
                <Route
                    element={
                        <ProtectedRoute>
                            <PortalLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route path="/portal" element={<PortalHome />} />
                    <Route path="/portal/agendar/:token" element={<PortalAgendar />} />
                    <Route path="/portal/conversas/:id" element={<PortalConversa />} />
                </Route>
                <Route
                    element={
                        <ProtectedRoute>
                            <StaffRoute>
                                <AppLayout />
                            </StaffRoute>
                        </ProtectedRoute>
                    }
                >
                    <Route path="/" element={<ListaEsperaDashboard />} />
                    <Route path="/matriculas/lista-espera" element={<ListaEspera />} />
                    <Route path="/matriculas/dashboard" element={<Navigate to="/" replace />} />
                    <Route path="/matriculas/capacidade" element={<CapacidadeTurmas />} />
                    <Route path="/matriculas/transferencias" element={<Transferencias />} />
                    <Route path="/matriculas/relatorio" element={<RelatorioDiretoria />} />
                    <Route path="/matriculas/lista-espera/novo" element={<ListaEsperaForm />} />
                    <Route path="/agenda" element={<Agenda />} />
                    <Route path="/agenda/configuracao" element={<AgendaConfiguracao />} />
                    <Route path="/responsaveis" element={<Responsaveis />} />
                    <Route path="/integracoes" element={<Integrations />} />
                    <Route path="/perfil" element={<Profile />} />
                    <Route path="/usuarios" element={<AdminRoute><Users /></AdminRoute>} />
                    <Route path="/equipes" element={<AdminRoute><Teams /></AdminRoute>} />
                </Route>
            </Routes>
        </AuthProvider>
    );
}
