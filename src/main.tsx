import React, { Suspense, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import App from './App'
import { AgentReportPage } from './components/AgentReport'
import { AlunoPortalPage } from './components/tickets/AlunoPortalPage'
import { AlunoVisualizacaoRoute } from './components/tickets/AlunoVisualizacao'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthProvider } from './hooks/use-auth'
import './index.css'

// code-split: formulário público embedado via iframe em sites externos não deve
// carregar o bundle do CRM (App.tsx/Kanban/Dashboard)
const PublicMarketingFormPage = React.lazy(() =>
    import('./components/marketing/PublicMarketingFormPage').then((m) => ({ default: m.PublicMarketingFormPage })))

// formulário público da Avaliação CPA (/avaliacao/:token): link enviado aos alunos, fora do Portal
const CpaFormPage = React.lazy(() =>
    import('./components/cpa/CpaFormPage').then((m) => ({ default: m.CpaFormPage })))

const PoloPublico = React.lazy(() =>
    import('./components/polos/PoloPublico').then((m) => ({ default: m.PoloPublico })))
const PoloPortal = React.lazy(() =>
    import('./components/polos/PoloPortal').then((m) => ({ default: m.PoloPortal })))
const IndicacaoPublica = React.lazy(() =>
    import('./components/indique/IndicacaoPublica').then((m) => ({ default: m.IndicacaoPublica })))
const CandidatoPublico = React.lazy(() =>
    import('./components/candidato/CandidatoPublico').then((m) => ({ default: m.CandidatoPublico })))
// matrícula pública (/matricula/:slug): dados, contrato na tela e aceite
const MatriculaPublica = React.lazy(() =>
    import('./components/matricula/MatriculaPublica').then((m) => ({ default: m.MatriculaPublica })))

// verificação pública de documentos emitidos (/verificar/:codigo)
const VerificarDocumento = React.lazy(() =>
    import('./components/documentos/VerificarDocumento').then((m) => ({ default: m.VerificarDocumento })))

// AVA (ambiente de estudos, fase de teste): rota /ava, fora de qualquer menu
const AvaPage = React.lazy(() =>
    import('./components/ava/AvaPage').then((m) => ({ default: m.AvaPage })))

// portal.ficv.edu.br = só o Portal do Aluno (mesmo deploy da Vercel do CRM): qualquer
// caminho nesse domínio abre o portal — EXCETO /connect, que é o CRM nesse mesmo domínio
// (pedido do usuário 02/10: "portal.ficv.edu.br/connect" em vez do link genérico da Vercel).
// /relatorio também escapa: é o link PÚBLICO de relatório de agente (AgentAdmin.tsx monta com
// window.location.origin) — se gerado a partir de .../connect, precisa abrir em qualquer
// domínio onde esse mesmo link for aberto, não só em /connect.
// /f também escapa: é o formulário público do Marketing (EmbedCodeModal.tsx monta o snippet com
// window.location.origin) — colado numa LP, precisa funcionar não importa de qual domínio do CRM
// o admin gerou o código (achado ao vivo 08/10: snippet gerado em portal.ficv.edu.br/connect caía
// no catch-all do portal, que não tem a rota /f e renderizava o login do aluno no lugar do form).
const isPortalHost = /^portal\./i.test(window.location.hostname)
const CRM_PATH = /^\/(connect|relatorio|f|aluno-visualizacao|avaliacao|ava|matricula|polo|verificar|candidato|indique|indicacao)(\/|$)/

// decidido a cada navegação (não só ao carregar): assim /aluno ↔ /ava troca sem recarregar a página
function Rotas() {
    const { pathname } = useLocation()
    const isCrmPath = CRM_PATH.test(pathname)
    // o visual novo dos campos (index.css) vale só para o CRM; páginas do aluno e públicas têm tema próprio
    useEffect(() => { document.body.dataset.forms = isPortalHost || isCrmPath || /^\/(aluno|atendimento)(\/|$)/.test(pathname) ? 'nativo' : '' }, [isCrmPath, pathname])
    return isPortalHost && !isCrmPath ? (
                <Routes>
                    <Route path="/*" element={<AlunoPortalPage />} />
                </Routes>
                ) : (
                <Routes>
                    <Route path="/relatorio/:token" element={<AgentReportPage />} />
                    <Route path="/aluno-visualizacao/:token" element={<AlunoVisualizacaoRoute />} />
                    <Route path="/aluno" element={<AlunoPortalPage />} />
                    <Route path="/indique" element={<AlunoPortalPage />} />
                    <Route path="/indicacao/:codigo" element={<Suspense fallback={null}><IndicacaoPublica /></Suspense>} />
                    <Route path="/atendimento" element={<Navigate to="/aluno" replace />} />
                    <Route path="/avaliacao" element={<AlunoPortalPage />} />
                    <Route path="/avaliacao/:token" element={<Suspense fallback={null}><CpaFormPage /></Suspense>} />
                    <Route path="/polo" element={<Suspense fallback={null}><PoloPortal /></Suspense>} />
                    <Route path="/polo/:token" element={<Suspense fallback={null}><PoloPublico /></Suspense>} />
                    <Route path="/candidato/:token" element={<Suspense fallback={null}><CandidatoPublico /></Suspense>} />
                    <Route path="/matricula/:slug" element={<Suspense fallback={null}><MatriculaPublica /></Suspense>} />
                    <Route path="/verificar/:codigo?" element={<Suspense fallback={null}><VerificarDocumento /></Suspense>} />
                    <Route path="/ava/*" element={<Suspense fallback={null}><AvaPage /></Suspense>} />
                    <Route path="/f/:slug" element={<Suspense fallback={null}><PublicMarketingFormPage /></Suspense>} />
                    <Route path="/*" element={<App />} />
                </Routes>
    )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <ErrorBoundary>
            <AuthProvider>
            <BrowserRouter>
                <Rotas />
            </BrowserRouter>
            </AuthProvider>
        </ErrorBoundary>
    </React.StrictMode>,
)
