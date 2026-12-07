export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      agenda_horarios: {
        Row: {
          atendente_id: string
          bloqueado: boolean
          created_at: string
          data: string
          duracao_min: number
          hora_inicio: string
          id: string
        }
        Insert: {
          atendente_id: string
          bloqueado?: boolean
          created_at?: string
          data: string
          duracao_min?: number
          hora_inicio: string
          id?: string
        }
        Update: {
          atendente_id?: string
          bloqueado?: boolean
          created_at?: string
          data?: string
          duracao_min?: number
          hora_inicio?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_horarios_atendente_id_fkey"
            columns: ["atendente_id"]
            isOneToOne: false
            referencedRelation: "atendentes"
            referencedColumns: ["id"]
          },
        ]
      }
      agendamentos: {
        Row: {
          aluno_nome: string | null
          created_at: string
          horario_id: string
          id: string
          link_id: string | null
          motivo: string | null
          responsavel_id: string
          status: string
          updated_at: string
        }
        Insert: {
          aluno_nome?: string | null
          created_at?: string
          horario_id: string
          id?: string
          link_id?: string | null
          motivo?: string | null
          responsavel_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          aluno_nome?: string | null
          created_at?: string
          horario_id?: string
          id?: string
          link_id?: string | null
          motivo?: string | null
          responsavel_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agendamentos_horario_id_fkey"
            columns: ["horario_id"]
            isOneToOne: false
            referencedRelation: "agenda_horarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendamentos_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "links_agendamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis"
            referencedColumns: ["id"]
          },
        ]
      }
      atendentes: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          profile_id: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          profile_id?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          profile_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atendentes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversa_mensagens: {
        Row: {
          anexo_nome: string | null
          anexo_path: string | null
          anexo_tamanho: number | null
          anexo_tipo: string | null
          autor_nome: string | null
          autor_tipo: string
          canal: string
          conversa_id: string
          corpo: string
          created_at: string
          externo_id: string | null
          id: string
          interna: boolean
          status_envio: string
        }
        Insert: {
          anexo_nome?: string | null
          anexo_path?: string | null
          anexo_tamanho?: number | null
          anexo_tipo?: string | null
          autor_nome?: string | null
          autor_tipo: string
          canal?: string
          conversa_id: string
          corpo: string
          created_at?: string
          externo_id?: string | null
          id?: string
          interna?: boolean
          status_envio?: string
        }
        Update: {
          anexo_nome?: string | null
          anexo_path?: string | null
          anexo_tamanho?: number | null
          anexo_tipo?: string | null
          autor_nome?: string | null
          autor_tipo?: string
          canal?: string
          conversa_id?: string
          corpo?: string
          created_at?: string
          externo_id?: string | null
          id?: string
          interna?: boolean
          status_envio?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversa_mensagens_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversa_mensagens_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "conversas_kanban"
            referencedColumns: ["id"]
          },
        ]
      }
      conversas: {
        Row: {
          aluno_nome: string | null
          assunto: string
          atendente_id: string | null
          canal: string
          created_at: string
          id: string
          numero: number
          responsavel_id: string
          status: string
          ultima_mensagem_em: string
          ultimo_autor: string | null
          updated_at: string
          visto_pela_equipe_em: string | null
          visto_pelo_responsavel_em: string | null
        }
        Insert: {
          aluno_nome?: string | null
          assunto: string
          atendente_id?: string | null
          canal?: string
          created_at?: string
          id?: string
          numero?: never
          responsavel_id: string
          status?: string
          ultima_mensagem_em?: string
          ultimo_autor?: string | null
          updated_at?: string
          visto_pela_equipe_em?: string | null
          visto_pelo_responsavel_em?: string | null
        }
        Update: {
          aluno_nome?: string | null
          assunto?: string
          atendente_id?: string | null
          canal?: string
          created_at?: string
          id?: string
          numero?: never
          responsavel_id?: string
          status?: string
          ultima_mensagem_em?: string
          ultimo_autor?: string | null
          updated_at?: string
          visto_pela_equipe_em?: string | null
          visto_pelo_responsavel_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversas_atendente_id_fkey"
            columns: ["atendente_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis"
            referencedColumns: ["id"]
          },
        ]
      }
      convites_responsavel: {
        Row: {
          created_at: string
          criado_por: string | null
          expira_em: string
          gerar_link_agendamento: boolean
          id: string
          responsavel_id: string
          tipo: string
          token: string
          usado_em: string | null
        }
        Insert: {
          created_at?: string
          criado_por?: string | null
          expira_em?: string
          gerar_link_agendamento?: boolean
          id?: string
          responsavel_id: string
          tipo?: string
          token?: string
          usado_em?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          expira_em?: string
          gerar_link_agendamento?: boolean
          id?: string
          responsavel_id?: string
          tipo?: string
          token?: string
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_responsavel_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_responsavel_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          created_at: string
          credentials: Json
          display_name: string
          id: string
          last_error: string | null
          last_sync_at: string | null
          last_sync_status: string | null
          provider: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          credentials?: Json
          display_name: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          last_sync_status?: string | null
          provider: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          credentials?: Json
          display_name?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          last_sync_status?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      links_agendamento: {
        Row: {
          created_at: string
          criado_por: string | null
          expira_em: string
          id: string
          responsavel_id: string
          token: string
          usado_em: string | null
        }
        Insert: {
          created_at?: string
          criado_por?: string | null
          expira_em?: string
          id?: string
          responsavel_id: string
          token?: string
          usado_em?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          expira_em?: string
          id?: string
          responsavel_id?: string
          token?: string
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "links_agendamento_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "links_agendamento_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis"
            referencedColumns: ["id"]
          },
        ]
      }
      lista_espera: {
        Row: {
          adicionado_por: string | null
          ano_letivo: number
          como_conheceu: string | null
          contato_status: string
          created_at: string
          data_entrada: string
          email: string | null
          escola_origem: string | null
          id: string
          nome_aluno: string
          nome_responsavel: string | null
          observacoes: string | null
          prioridade: string
          serie: string
          sponte_aluno_id: number | null
          status: string
          telefone: string | null
          turno: string
          updated_at: string
        }
        Insert: {
          adicionado_por?: string | null
          ano_letivo: number
          como_conheceu?: string | null
          contato_status?: string
          created_at?: string
          data_entrada?: string
          email?: string | null
          escola_origem?: string | null
          id?: string
          nome_aluno: string
          nome_responsavel?: string | null
          observacoes?: string | null
          prioridade?: string
          serie: string
          sponte_aluno_id?: number | null
          status?: string
          telefone?: string | null
          turno?: string
          updated_at?: string
        }
        Update: {
          adicionado_por?: string | null
          ano_letivo?: number
          como_conheceu?: string | null
          contato_status?: string
          created_at?: string
          data_entrada?: string
          email?: string | null
          escola_origem?: string | null
          id?: string
          nome_aluno?: string
          nome_responsavel?: string | null
          observacoes?: string | null
          prioridade?: string
          serie?: string
          sponte_aluno_id?: number | null
          status?: string
          telefone?: string | null
          turno?: string
          updated_at?: string
        }
        Relationships: []
      }
      motivos_transferencia: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          role: string
          team_id: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          role?: string
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      responsaveis: {
        Row: {
          alunos: string | null
          created_at: string
          email: string
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          alunos?: string | null
          created_at?: string
          email: string
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          alunos?: string | null
          created_at?: string
          email?: string
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      respostas_rapidas: {
        Row: {
          atalho: string
          ativo: boolean
          corpo: string
          created_at: string
          id: string
        }
        Insert: {
          atalho: string
          ativo?: boolean
          corpo: string
          created_at?: string
          id?: string
        }
        Update: {
          atalho?: string
          ativo?: boolean
          corpo?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      sponte_matriculas: {
        Row: {
          aluno: string | null
          aluno_id: number
          celular: string | null
          contratante: string | null
          contrato_id: number
          created_at: string | null
          curso_id: string | null
          data_encerramento: string | null
          data_inicio: string | null
          data_matricula: string | null
          data_termino: string | null
          financeiro_lancado: string | null
          id: string
          nome_curso: string | null
          nome_matriz_curricular: string | null
          nome_turma: string | null
          numero_contrato: string | null
          situacao: string | null
          situacao_id: number | null
          synced_at: string | null
          tipo_contrato_id: number | null
          turma_id: number | null
        }
        Insert: {
          aluno?: string | null
          aluno_id: number
          celular?: string | null
          contratante?: string | null
          contrato_id: number
          created_at?: string | null
          curso_id?: string | null
          data_encerramento?: string | null
          data_inicio?: string | null
          data_matricula?: string | null
          data_termino?: string | null
          financeiro_lancado?: string | null
          id?: string
          nome_curso?: string | null
          nome_matriz_curricular?: string | null
          nome_turma?: string | null
          numero_contrato?: string | null
          situacao?: string | null
          situacao_id?: number | null
          synced_at?: string | null
          tipo_contrato_id?: number | null
          turma_id?: number | null
        }
        Update: {
          aluno?: string | null
          aluno_id?: number
          celular?: string | null
          contratante?: string | null
          contrato_id?: number
          created_at?: string | null
          curso_id?: string | null
          data_encerramento?: string | null
          data_inicio?: string | null
          data_matricula?: string | null
          data_termino?: string | null
          financeiro_lancado?: string | null
          id?: string
          nome_curso?: string | null
          nome_matriz_curricular?: string | null
          nome_turma?: string | null
          numero_contrato?: string | null
          situacao?: string | null
          situacao_id?: number | null
          synced_at?: string | null
          tipo_contrato_id?: number | null
          turma_id?: number | null
        }
        Relationships: []
      }
      sponte_parcelas: {
        Row: {
          aluno_id: number | null
          bolsa_associada: string | null
          categoria: string | null
          categoria_id: number | null
          conta_creditar: string | null
          conta_receber_id: number
          data_pagamento: string | null
          forma_cobranca: string | null
          id: string
          numero_parcela: string | null
          sacado: string | null
          situacao_parcela: string | null
          synced_at: string | null
          valor_pago: number | null
          valor_parcela: number | null
          vencimento: string | null
        }
        Insert: {
          aluno_id?: number | null
          bolsa_associada?: string | null
          categoria?: string | null
          categoria_id?: number | null
          conta_creditar?: string | null
          conta_receber_id: number
          data_pagamento?: string | null
          forma_cobranca?: string | null
          id?: string
          numero_parcela?: string | null
          sacado?: string | null
          situacao_parcela?: string | null
          synced_at?: string | null
          valor_pago?: number | null
          valor_parcela?: number | null
          vencimento?: string | null
        }
        Update: {
          aluno_id?: number | null
          bolsa_associada?: string | null
          categoria?: string | null
          categoria_id?: number | null
          conta_creditar?: string | null
          conta_receber_id?: number
          data_pagamento?: string | null
          forma_cobranca?: string | null
          id?: string
          numero_parcela?: string | null
          sacado?: string | null
          situacao_parcela?: string | null
          synced_at?: string | null
          valor_pago?: number | null
          valor_parcela?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      sponte_turmas: {
        Row: {
          ano_letivo: number | null
          created_at: string | null
          curso: string | null
          curso_id: number | null
          data_inicio: string | null
          data_termino: string | null
          horario: string | null
          id: string
          matriz_curricular: string | null
          max_alunos: number | null
          nome: string | null
          observacao: string | null
          professor_regente: string | null
          sigla: string | null
          situacao: string | null
          synced_at: string | null
          turma_id: number
          turno: string | null
          vagas_ocupadas: number | null
        }
        Insert: {
          ano_letivo?: number | null
          created_at?: string | null
          curso?: string | null
          curso_id?: number | null
          data_inicio?: string | null
          data_termino?: string | null
          horario?: string | null
          id?: string
          matriz_curricular?: string | null
          max_alunos?: number | null
          nome?: string | null
          observacao?: string | null
          professor_regente?: string | null
          sigla?: string | null
          situacao?: string | null
          synced_at?: string | null
          turma_id: number
          turno?: string | null
          vagas_ocupadas?: number | null
        }
        Update: {
          ano_letivo?: number | null
          created_at?: string | null
          curso?: string | null
          curso_id?: number | null
          data_inicio?: string | null
          data_termino?: string | null
          horario?: string | null
          id?: string
          matriz_curricular?: string | null
          max_alunos?: number | null
          nome?: string | null
          observacao?: string | null
          professor_regente?: string | null
          sigla?: string | null
          situacao?: string | null
          synced_at?: string | null
          turma_id?: number
          turno?: string | null
          vagas_ocupadas?: number | null
        }
        Relationships: []
      }
      teams: {
        Row: {
          active: boolean
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      transferencias: {
        Row: {
          adicionado_por: string | null
          aluno_nome: string
          ano_ingresso: number | null
          ano_letivo: number
          created_at: string
          data_solicitacao: string
          desconto_atual: number | null
          feedback_coordenacao: string | null
          id: string
          motivo: string | null
          observacoes: string | null
          ra: string | null
          responsavel_caso: string | null
          responsavel_nome: string | null
          resultado: string | null
          sponte_aluno_id: number | null
          status: string
          telefone: string | null
          ultima_turma: string | null
          updated_at: string
        }
        Insert: {
          adicionado_por?: string | null
          aluno_nome: string
          ano_ingresso?: number | null
          ano_letivo: number
          created_at?: string
          data_solicitacao?: string
          desconto_atual?: number | null
          feedback_coordenacao?: string | null
          id?: string
          motivo?: string | null
          observacoes?: string | null
          ra?: string | null
          responsavel_caso?: string | null
          responsavel_nome?: string | null
          resultado?: string | null
          sponte_aluno_id?: number | null
          status?: string
          telefone?: string | null
          ultima_turma?: string | null
          updated_at?: string
        }
        Update: {
          adicionado_por?: string | null
          aluno_nome?: string
          ano_ingresso?: number | null
          ano_letivo?: number
          created_at?: string
          data_solicitacao?: string
          desconto_atual?: number | null
          feedback_coordenacao?: string | null
          id?: string
          motivo?: string | null
          observacoes?: string | null
          ra?: string | null
          responsavel_caso?: string | null
          responsavel_nome?: string | null
          resultado?: string | null
          sponte_aluno_id?: number | null
          status?: string
          telefone?: string | null
          ultima_turma?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      turma_capacidade_legal: {
        Row: {
          capacidade_legal: number
          turma_id: number
          updated_at: string
        }
        Insert: {
          capacidade_legal: number
          turma_id: number
          updated_at?: string
        }
        Update: {
          capacidade_legal?: number
          turma_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turma_capacidade_legal_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: true
            referencedRelation: "sponte_turmas"
            referencedColumns: ["turma_id"]
          },
        ]
      }
    }
    Views: {
      conversas_kanban: {
        Row: {
          aluno_nome: string | null
          assunto: string | null
          atendente_id: string | null
          atendente_nome: string | null
          canal: string | null
          id: string | null
          nao_lidas_equipe: number | null
          numero: number | null
          prazo_agendar_ate: string | null
          responsavel_id: string | null
          responsavel_nome: string | null
          status: string | null
          ultima_mensagem_em: string | null
          ultimo_autor: string | null
          visita_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversas_atendente_id_fkey"
            columns: ["atendente_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      abre_conversa_para_visita: {
        Args: { p_agendamento: string }
        Returns: undefined
      }
      bolsa_predominante_mensalidade: {
        Args: { p_ano: number }
        Returns: {
          aluno_id: number
          bolsa: string
          parcelas: number
        }[]
      }
      conversas_processar_prazos: { Args: never; Returns: undefined }
      equipe_responder_conversa: {
        Args: {
          p_anexo_nome?: string
          p_anexo_path?: string
          p_anexo_tamanho?: number
          p_anexo_tipo?: string
          p_conversa: string
          p_corpo: string
          p_interna?: boolean
        }
        Returns: undefined
      }
      get_alunos_com_bolsa: {
        Args: { p_ano: number; p_bolsa: string }
        Returns: {
          aluno: string
          aluno_id: number
          mensalidade_media: number
          parcelas: number
        }[]
      }
      get_bolsas_mensalidade: {
        Args: { p_ano: number }
        Returns: {
          alunos: number
          bolsa: string
        }[]
      }
      get_dashboard_anos_letivos: {
        Args: never
        Returns: {
          ano_letivo: number
        }[]
      }
      get_indicadores_mensalidade: {
        Args: { p_ano: number }
        Returns: {
          alunos: number
          alunos_bolsa: number
          ano: number
          desconto_pct: number
          pct_bolsa: number
          ticket_medio: number
        }[]
      }
      get_lista_espera_por_como_conheceu: {
        Args: {
          p_ano_letivo?: number
          p_serie?: string
          p_status?: string
          p_turno?: string
        }
        Returns: {
          como_conheceu: string
          total: number
        }[]
      }
      get_lista_espera_por_escola_origem: {
        Args: {
          p_ano_letivo?: number
          p_serie?: string
          p_status?: string
          p_turno?: string
        }
        Returns: {
          escola_origem: string
          total: number
        }[]
      }
      get_lista_espera_stats_turma: {
        Args: {
          p_ano_letivo?: number
          p_serie?: string
          p_status?: string
          p_turno?: string
        }
        Returns: {
          ativos: number
          inativos: number
          serie: string
          total: number
        }[]
      }
      get_lista_espera_tempo_na_lista: {
        Args: {
          p_ano_letivo?: number
          p_serie?: string
          p_status?: string
          p_turno?: string
        }
        Returns: {
          bucket: string
          serie: string
          total: number
        }[]
      }
      get_matriculados_periodo: {
        Args: {
          p_busca?: string
          p_end: string
          p_serie?: string
          p_start: string
          p_turno?: string
        }
        Returns: {
          aluno: string
          aluno_id: number
          data_matricula: string
          nome_curso: string
          nome_turma: string
          situacao: string
          turno: string
        }[]
      }
      get_matriculas_dia_sequencial: {
        Args: never
        Returns: {
          ano_letivo: number
          dia: string
          dia_sequencial: number
          novatos: number
          total: number
        }[]
      }
      get_matriculas_por_dia: {
        Args: { p_ano_letivo: number }
        Returns: {
          dia: string
          total: number
        }[]
      }
      get_matriculas_por_dia_periodo: {
        Args: { p_end: string; p_start: string }
        Returns: {
          dia: string
          total: number
        }[]
      }
      get_matriculas_status_dia_sequencial: {
        Args: never
        Returns: {
          ano_letivo: number
          dia_sequencial: number
          efetivadas: number
          pre_matriculas: number
        }[]
      }
      get_matriculas_status_por_dia_periodo: {
        Args: { p_end: string; p_start: string }
        Returns: {
          dia: string
          efetivadas: number
          pre_matriculas: number
        }[]
      }
      get_resumo_alunos_ano: {
        Args: { p_ano?: number }
        Returns: {
          ativos: number
          inativos: number
          pre_matriculas: number
          total: number
          turmas: number
        }[]
      }
      get_resumo_matriculas_periodo: {
        Args: { p_end: string; p_start: string }
        Returns: {
          efetivadas: number
          pre_matriculas: number
        }[]
      }
      get_taxa_rematricula: {
        Args: { p_ano_anterior: number; p_ano_atual: number; p_ate?: string }
        Returns: {
          taxa: number
          veteranos_esperados: number
          veteranos_matriculados: number
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      is_responsavel: { Args: never; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      is_supervisor_or_admin: { Args: never; Returns: boolean }
      meses_antecipado_mensalidade: { Args: { p_ano: number }; Returns: number }
      meses_parcelas_antecipadas: {
        Args: { p_ano: number }
        Returns: {
          aluno_id: number
          meses: number
          parcela_id: string
          valor: number
        }[]
      }
      portal_agendar: {
        Args: {
          p_aluno_nome: string
          p_horario_id: string
          p_motivo: string
          p_token: string
        }
        Returns: string
      }
      portal_cancelar: {
        Args: { p_agendamento_id: string }
        Returns: undefined
      }
      portal_horarios_disponiveis: {
        Args: never
        Returns: {
          atendente: string
          data: string
          duracao_min: number
          hora_inicio: string
          horario_id: string
        }[]
      }
      portal_marcar_lida: { Args: { p_conversa: string }; Returns: undefined }
      portal_nao_lidas: {
        Args: never
        Returns: {
          assunto: string
          conversa_id: string
          numero: number
          total: number
        }[]
      }
      portal_nova_conversa: {
        Args: { p_aluno_nome: string; p_assunto: string; p_corpo: string }
        Returns: string
      }
      portal_responder_conversa: {
        Args: {
          p_anexo_nome?: string
          p_anexo_path?: string
          p_anexo_tamanho?: number
          p_anexo_tipo?: string
          p_conversa: string
          p_corpo: string
        }
        Returns: undefined
      }
      sincroniza_conversas_com_agenda: {
        Args: { p_responsavel: string }
        Returns: undefined
      }
      valor_liquido_parcela: {
        Args: {
          p_bolsa: string
          p_pago: number
          p_situacao: string
          p_valor: number
        }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

// Helpers de conveniência usados pelo app (não gerados pelo CLI)
// ============================================================

export type Role = "admin" | "supervisor" | "agente" | "responsavel";

export type Profile = Omit<Database["public"]["Tables"]["profiles"]["Row"], "role"> & { role: Role };
export type Team = Database["public"]["Tables"]["teams"]["Row"];

/** Integração como devolvida (mascarada) pela Edge Function `integrations-list`. */
export interface IntegrationSummary {
    provider: string;
    display_name: string;
    status: "disconnected" | "connected" | "error";
    last_sync_at: string | null;
    last_sync_status: string | null;
    last_error: string | null;
    updated_at: string;
    credential_preview: Record<string, unknown>;
}

export type ListaEspera = Database["public"]["Tables"]["lista_espera"]["Row"];
export type ListaEsperaInsert = Database["public"]["Tables"]["lista_espera"]["Insert"];
export type ListaEsperaUpdate = Database["public"]["Tables"]["lista_espera"]["Update"];
export type ListaEsperaStatsTurma =
    Database["public"]["Functions"]["get_lista_espera_stats_turma"]["Returns"][number];

export type SponteTurma = Database["public"]["Tables"]["sponte_turmas"]["Row"];
export type TurmaCapacidadeLegal = Database["public"]["Tables"]["turma_capacidade_legal"]["Row"];
export type MatriculasPorDia = Database["public"]["Functions"]["get_matriculas_por_dia"]["Returns"][number];
export type MatriculasStatusPorDia = Database["public"]["Functions"]["get_matriculas_status_por_dia_periodo"]["Returns"][number];
export type OrigemEscolaCount = Database["public"]["Functions"]["get_lista_espera_por_escola_origem"]["Returns"][number];
export type ComoConheceuCount = Database["public"]["Functions"]["get_lista_espera_por_como_conheceu"]["Returns"][number];
export type MatriculadoRow = Database["public"]["Functions"]["get_matriculados_periodo"]["Returns"][number];
export type MatriculaDiaSequencial = Database["public"]["Functions"]["get_matriculas_dia_sequencial"]["Returns"][number];
export type TaxaRematricula = Database["public"]["Functions"]["get_taxa_rematricula"]["Returns"][number];

export type Transferencia = Database["public"]["Tables"]["transferencias"]["Row"];
export type TransferenciaInsert = Database["public"]["Tables"]["transferencias"]["Insert"];
export type TransferenciaUpdate = Database["public"]["Tables"]["transferencias"]["Update"];
export type MotivoTransferencia = Database["public"]["Tables"]["motivos_transferencia"]["Row"];
export type Responsavel = Database["public"]["Tables"]["responsaveis"]["Row"];
export type ResponsavelInsert = Database["public"]["Tables"]["responsaveis"]["Insert"];
export type ResponsavelUpdate = Database["public"]["Tables"]["responsaveis"]["Update"];
export type Atendente = Database["public"]["Tables"]["atendentes"]["Row"];
export type AgendaHorario = Database["public"]["Tables"]["agenda_horarios"]["Row"];
export type LinkAgendamento = Database["public"]["Tables"]["links_agendamento"]["Row"];
export type ConviteResponsavel = Database["public"]["Tables"]["convites_responsavel"]["Row"];
export type Agendamento = Database["public"]["Tables"]["agendamentos"]["Row"];
export type AgendamentoStatus = Agendamento["status"];
export type HorarioDisponivel = Database["public"]["Functions"]["portal_horarios_disponiveis"]["Returns"][number];

export type ConversaMensagem = Database["public"]["Tables"]["conversa_mensagens"]["Row"];
export type ConversaStatus = "nao_contatado" | "aguardando" | "agendado" | "em_contato" | "sem_resposta" | "perdeu_prazo";
