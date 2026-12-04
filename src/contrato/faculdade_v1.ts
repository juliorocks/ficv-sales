import corpo from './faculdade_v1.txt?raw'
import anexo1 from './faculdade_v1_anexo1.txt?raw'

/** Modelo da Faculdade (v1, rascunho: ainda não publicado, aguarda revisão do jurídico). Fonte do texto que vai para `contrato_modelos`. */
export const CONTRATO_FACULDADE_V1 = { empresa: 'faculdade', codigo: 'prestacao-servicos-educacionais', versao: 1, titulo: 'Contrato de Prestação de Serviços Educacionais', corpo, anexos: [{ codigo: 'anexo-1-lgpd', titulo: 'Anexo I – Termo de Privacidade e Proteção de Dados Pessoais', corpo: anexo1 }] }
