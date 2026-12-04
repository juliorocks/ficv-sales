export interface User {
    id: string
    email?: string
    full_name: string
    role: 'admin' | 'agent' | 'secretaria' | 'tutor' | 'coordenador' | 'atendente' | 'biblioteca' | 'professor' | 'recepcao'
    papeis_extra?: string[] | null // hoje só 'agent' (ex.: secretaria que também atende o Comercial)
    avatar_url?: string | null
}

export type UserRole = 'admin' | 'atendente' | 'visualizador'

export interface Lead {
    id: number
    nome_completo: string
    email: string | null
    telefone: string
    curso_interesse: number | null
    valor_oportunidade: number
    stage_id: number
    data_entrada: string
    stage_entry_date?: string | null;
    updated_at?: string | null;
    observacoes?: string
    attachments?: string[]
    source_id?: number | null
    temperatura?: 'frio' | 'morno' | 'quente' | null;
    status_wide?: 'ok_wide' | 'erro' | null;
    perfil?: 'aluno' | null;
    assigned_to_id?: string | null;
    motivo_perda_id?: number | null;
    contact_count: number;
    widechat_contact_id?: string | null;
    widechat_session_id?: string | null;
    widechat_attendance_id?: string | null;
    fonte_lead?: string | null;
    partner_id?: string | null;
    vivaconnect_channel_id?: number | null;
}

export type PartnerType = 'influencer' | 'polo' | 'other';

export interface Partner {
    id: string;
    name: string;
    slug: string;
    type: PartnerType;
    target_url?: string | null;
    social_media_url?: string | null; // Added
    coupon?: string | null; // Added
    active: boolean;
    created_at: string;
    updated_at: string;
    // Agregados para view
    clicks_count?: number;
    leads_count?: number;
}

export interface ReferralClick {
    id: string;
    partner_id: string;
    ip_address?: string | null;
    user_agent?: string | null;
    referrer?: string | null;
    created_at: string;
    metadata?: any;
}

export interface LeadHistory {
    id: number
    lead_id: number
    from_stage_id?: number
    to_stage_id: number
    changed_at: string
    changed_by: string
    motivo_perda_id?: number | null
    motivos_perda?: { motivo: string } | null
    users?: { name: string } | null
    from_stage?: { name: string } | null
    to_stage?: { name: string } | null
}

export interface Stage {
    id: number;
    name: string;
    order: number;
    title_color?: string | null;
    bg_color?: string | null;
}

export interface Course {
    id: number;
    name: string;
    type: string;
    default_value?: number | null;
}

export interface LeadSource {
    id: number;
    name: string;
    icon: string;
    color: string;
}

export interface LossReason {
    id: number;
    motivo: string;
}

export type MarketingFormFieldType = 'text' | 'phone' | 'email' | 'select' | 'checkbox' | 'radio' | 'static_text' | 'spacer'

export interface MarketingFormField {
    id: string
    type: MarketingFormFieldType
    label?: string
    placeholder?: string
    required?: boolean
    options?: string[]
    content?: string
    height?: number
    width?: 'full' | 'half'
    role?: 'name' | 'whatsapp' | 'email' | 'preferred_contact' | null
}

export interface MarketingFormDesign {
    background_color?: string
    text_color?: string
    border_color?: string
    border_radius?: number
    font?: string
    field_size?: 'sm' | 'md' | 'lg'
    field_background_color?: string
    button_color?: string
    button_text_color?: string
}

export type MarketingFormPostSubmit =
    | { type: 'message'; message: string }
    | { type: 'redirect'; url: string }
    | { type: 'whatsapp'; whatsapp_number: string; message_template: string }

export interface MarketingForm {
    id: number
    slug: string
    name: string
    course_id: number | null
    source_id: number
    fields: MarketingFormField[]
    design: MarketingFormDesign
    post_submit: MarketingFormPostSubmit
    allowed_domains: string[]
    lgpd_enabled: boolean
    lgpd_text: string | null
    ativo: boolean
    view_count: number
    created_at: string
    updated_at: string
    courses?: { name: string } | null
}

export interface MarketingFormSubmission {
    id: number
    form_id: number
    lead_id: number | null
    payload: Record<string, unknown>
    utm: Record<string, unknown> | null
    ip: string | null
    referrer: string | null
    outcome: 'pending' | 'created' | 'updated' | 'rejected'
    reject_reason: string | null
    created_at: string
    leads?: { nome_completo: string } | null
}

export interface LeadForm {
    id: string
    name: string
    course_id: number
    source_id: number | null
    courses: { name: string } | null
    lead_sources: { name: string, icon: string, color: string } | null
    title?: string | null
    description?: string | null
    button_text?: string | null
    background_color?: string | null
    text_color?: string | null
    button_color?: string | null
    button_text_color?: string | null
    input_bg_color?: string | null
    input_border_color?: string | null
    input_text_color?: string | null
    success_message_title?: string | null
    success_message_description?: string | null
}

export interface LeadNote {
    id: number;
    lead_id: number;
    note: string;
    created_at: string;
    created_by: string;
    users?: { name: string } | null;
}

export type FollowupStatus = 'pending' | 'done' | 'cancelled';

export interface LeadFollowup {
    id: number;
    lead_id: number | null;
    title: string | null;
    note: string | null;
    due_at: string;
    status: FollowupStatus;
    assigned_to: string | null;
    created_by: string | null;
    created_at: string;
    completed_at: string | null;
    completed_by: string | null;
    /** dispara a mensagem sozinha no horário marcado (a Vivi escreve com base na `note`) —
     * vem TRUE por padrão, tem checkbox pra desmarcar. Só funciona pra lead do VivaConnect
     * por enquanto (WideChat depende do login pessoal do atendente). */
    auto_send: boolean;
    /** quando o envio automático de fato saiu (null = ainda não, ou foi concluído na mão) */
    auto_sent_at: string | null;
    // joins opcionais
    lead?: { id: number; nome_completo: string; telefone: string | null } | null;
    assignee?: { full_name: string | null; avatar_url: string | null } | null;
    creator?: { full_name: string | null } | null;
}

export interface LeadPendingReply {
    lead_id: number;
    pending_count: number;
    last_inbound_at: string | null;
}

export interface AuditLog {
    id: number;
    created_at: string;
    user_id: string | null;
    action: string;
    details: {
        lead_id?: number;
        lead_name?: string;
        updated_by?: string;
        changes?: { field: string; from: any; to: any }[];
    };
    users?: { name: string } | null;
}

// ============================================================
// MÓDULO DE TICKETS
// ============================================================

export type TicketCategoria =
  | 'financeiro'
  | 'academico'
  | 'secretaria'
  | 'suporte_tecnico'
  | 'certificado'
  | 'cancelamento'
  | 'biblioteca'
  | 'outros'

export type TicketStatus =
  | 'aberto'
  | 'em_atendimento'
  | 'aguardando_aluno'
  | 'resolvido'
  | 'fechado'

export type TicketPrioridade = 'baixa' | 'media' | 'alta' | 'urgente'

export interface Ticket {
  id: number
  protocolo: string
  titulo: string
  categoria: TicketCategoria
  prioridade: TicketPrioridade
  status: TicketStatus
  aluno_id: string
  aluno_nome: string
  aluno_email: string
  atendente_id: string | null
  curso_id: number | null
  curso_nome: string | null
  nivel: 'pos' | 'graduacao' | null
  created_at: string
  updated_at: string
  first_response_at: string | null
  resolved_at: string | null
  avaliado: boolean
  ai_resolved: boolean
  // joins
  atendente?: { full_name: string } | null
  curso?: { name: string; type: string } | null
}

export interface TicketMessage {
  id: number
  ticket_id: number
  autor_id: string
  autor_nome: string
  autor_role: 'aluno' | 'atendente' | 'admin' | 'agent' | 'secretaria' | 'tutor' | 'coordenador' | 'biblioteca' | 'tutor_virtual'
  conteudo: string
  interno: boolean
  attachments?: { name: string; url: string; type: string; size: number }[] | null
  deleted_at?: string | null
  deleted_by?: string | null
  created_at: string
}

export interface TicketEvaluation {
  id: number
  ticket_id: number
  aluno_id: string
  csat_nota: number      // 1-5
  ces_nota: number       // 1-7
  fcr_resolvido: boolean
  nps_nota: number | null // 0-10
  comentario: string | null
  created_at: string
}

// ============================================================
// MÓDULO DE EQUIPES
// ============================================================

export interface Team {
  id: string
  name: string
  description?: string | null
  color: string
  icon: string
  active: boolean
  created_at: string
  updated_at: string
}

export interface AgentProfile {
  id: string
  name: string
  photo_url?: string | null
  score_target: number
  email?: string | null
  phone?: string | null
  notes?: string | null
  team_id?: string | null
  active: boolean
  team?: Team | null
}
