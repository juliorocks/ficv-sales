import { useEffect, useState } from 'react'
import { Bell, BookOpen, GraduationCap, Home, LogOut, Moon, RefreshCw, Sun, UserRound, Ticket as TicketIcon, Wallet, FolderOpen } from 'lucide-react'
import { InstallAppButton } from '../tickets/InstallAppBanner'
import { PortalPerfil } from './PortalPerfil'

export type PortalTab = 'inicio' | 'financeiro' | 'notas' | 'chamados' | 'cadastro' | 'documentos' | 'estudos' | 'indique'

const CHAVE = 'ficv_portal_tema'
const TITULOS: Partial<Record<PortalTab, [string, string]>> = {
  financeiro: ['Financeiro', 'Parcelas, pagamentos e boletos.'],
  notas: ['Notas', 'Suas notas, médias e faltas por período.'],
  chamados: ['Atendimento', 'Abra solicitações e acompanhe o atendimento.'],
  cadastro: ['Cadastro', 'Seus dados e contratos de matrícula.'],
  indique: ['Indique e Ganhe', 'Indique amigos e ganhe desconto na sua mensalidade.'],
  documentos: ['Documentos', 'Envie seus documentos e acompanhe o que a secretaria já conferiu.'],
}

/** Tema claro/escuro do Portal (inclui o Ambiente de Estudos). Padrão: claro, como o Portal sempre foi. */
export function usePortalTema() {
  const [escuro, setEscuro] = useState(() => { try { return localStorage.getItem(CHAVE) === 'escuro' } catch { return false } })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', escuro)
    try { localStorage.setItem(CHAVE, escuro ? 'escuro' : 'claro') } catch { /* sem storage */ }
  }, [escuro])
  return { escuro, alternar: () => setEscuro(e => !e) }
}

type Props = {
  tab: PortalTab
  onTab: (t: PortalTab) => void
  aguardando?: number
  docsPendentes?: number
  mostrarEstudos?: boolean
  onRefresh: () => void
  refreshing?: boolean
  onLogout?: () => void
  children: React.ReactNode
}

/** Cabeçalho, abas (topo no computador, barra de baixo no celular) e tema do Portal do Aluno. */
export function PortalShell({ tab, onTab, aguardando = 0, docsPendentes = 0, mostrarEstudos, onRefresh, refreshing, onLogout, children }: Props) {
  const { escuro, alternar } = usePortalTema()
  const tabs = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'financeiro', label: 'Financeiro', icon: Wallet },
    { id: 'notas', label: 'Notas', icon: BookOpen },
    { id: 'chamados', label: 'Atendimento', icon: TicketIcon, badge: aguardando },
    { id: 'documentos', label: 'Documentos', icon: FolderOpen, badge: docsPendentes },
        ...(mostrarEstudos ? [{ id: 'estudos', label: 'AVA', icon: GraduationCap, badge: 0 }] : []),
  ] as { id: PortalTab; label: string; icon: typeof Home; badge?: number }[]

  return (
    <div className="min-h-screen ava-tema portal-novo bg-[var(--ava-bg)] text-[var(--ava-text)] overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-[rgba(255,255,255,.12)] bg-[#0d1431] px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="https://siteficv.vercel.app/images/test-logo.png" alt="FICV" className="h-8 sm:h-9 w-auto object-contain"
            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
          <div className="border-l border-[rgba(255,255,255,.12)] pl-3">
            <p className="text-xs font-semibold text-[#F0EDE8]">Portal do Aluno</p>
          </div>
        </div>
        <div className="flex items-center gap-4 sm:gap-5">
          <button onClick={() => onTab('chamados')} aria-label="Notificações" className="relative text-[#8A8A9A] hover:text-[#F0EDE8] transition-colors">
            <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            {aguardando > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-[#E9B64A] text-[9px] font-bold text-[#0d1431]">{aguardando}</span>
            )}
          </button>
          <button onClick={alternar} aria-label={escuro ? 'Tema claro' : 'Tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'}
            className="text-[#8A8A9A] hover:text-[#F0EDE8] transition-colors">
            {escuro ? <Sun className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> : <Moon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />}
          </button>
          <InstallAppButton />
          <PortalPerfil />
          <button onClick={onRefresh} disabled={refreshing} aria-label="Atualizar" className="flex items-center gap-1.5 text-xs text-[#8A8A9A] hover:text-[#F0EDE8] transition-colors">
            <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">Atualizar</span>
          </button>
          {onLogout && (
            <button onClick={onLogout} className="flex items-center gap-1.5 text-xs text-[#8A8A9A] hover:text-red-400 transition-colors">
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> <span className="hidden sm:inline">Sair</span>
            </button>
          )}
        </div>
      </header>

      <nav className="hidden sm:block border-b border-[rgba(255,255,255,.12)] bg-[#0d1431] px-6">
        <div className="max-w-3xl mx-auto flex gap-1">
          {tabs.map(t => (
            <button key={t.id} onClick={() => onTab(t.id)}
              className={`relative flex items-center gap-1.5 px-3 py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${tab === t.id ? 'border-[#E9B64A] text-[#F0EDE8] font-semibold' : 'border-transparent text-[#8A8A9A] hover:text-[#F0EDE8]'}`}>
              <t.icon className="w-4 h-4" /> {t.label}
              {!!t.badge && t.badge > 0 && <span className="ml-0.5 text-[10px] bg-purple-500 text-white rounded-full px-1.5">{t.badge}</span>}
            </button>
          ))}
        </div>
      </nav>

      {TITULOS[tab] && (
        <section className="relative overflow-hidden text-white" style={{ background: 'linear-gradient(135deg,#18224f,#0d1431)' }}>
          <div aria-hidden className={`absolute inset-0 bg-cover bg-center bg-no-repeat`} style={{ backgroundImage: `url(${'/ava-hero-padrao.jpg'})` }} />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg,rgba(13,20,49,.96) 0%,rgba(13,20,49,.82) 45%,rgba(13,20,49,.55) 100%)' }} />
        <div className="absolute inset-0 bg-[#0d1431]/30 sm:hidden" />
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
            <p className="ava-mono text-[11px] sm:text-xs text-[#E9B64A]">Portal do Aluno</p>
            <h1 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight leading-tight mt-2">{TITULOS[tab]![0]}</h1>
            <p className="text-sm sm:text-base text-white/75 mt-2 max-w-xl">{TITULOS[tab]![1]}</p>
          </div>
        </section>
      )}

      {children}

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[rgba(255,255,255,.12)] bg-[#0d1431]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => { onTab(t.id); window.scrollTo({ top: 0 }) }}
              className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] transition-colors ${tab === t.id ? 'text-[#E9B64A] font-semibold' : 'text-[#8A8A9A]'}`}>
              {tab === t.id && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#E9B64A]" />}
              <span className="relative">
                <t.icon className="w-[22px] h-[22px]" />
                {!!t.badge && t.badge > 0 && <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] text-[10px] leading-[18px] text-center bg-purple-500 text-white rounded-full px-1">{t.badge}</span>}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
