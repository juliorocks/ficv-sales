import { supabase } from '../../lib/supabase'
import { withTimeout } from '../../utils/withTimeout'
import { extractFnErrorMessage } from '../../utils/functionsError'

export async function indiqueCall<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await withTimeout(supabase.functions.invoke('indique-api', { body: { action, ...payload } }), 30000, 'indique-api')
  if (error) throw new Error(await extractFnErrorMessage(error, 'Não foi possível concluir agora.'))
  if ((data as any)?.error) throw new Error((data as any).error)
  return data as T
}

export const CURSOS_INDIQUE = ['Direito', 'Teologia Presencial', 'Teologia EAD', 'Psicologia']
export const linkIndicacao = (codigo: string) => `${window.location.origin}/indicacao/${codigo}`
export const textoCompartilhar = (nome: string | null, link: string) =>
  `Oi! ${nome ? `Sou aluno(a) da FICV e ` : ''}quero te indicar a Faculdade Internacional Cidade Viva (graduação em Direito, Teologia e Psicologia). Deixe seus dados neste link que a equipe entra em contato: ${link}`
