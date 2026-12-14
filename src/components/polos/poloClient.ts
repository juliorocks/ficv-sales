import { createClient } from '@supabase/supabase-js'

// Cliente só do portal do polo, com sessão em chave própria: quem está logado como aluno ou equipe
// no mesmo navegador (mesmo domínio) não "entra" no portal do polo com aquela conta.
export const poloSupabase = createClient(import.meta.env.VITE_SUPABASE_URL || '', import.meta.env.VITE_SUPABASE_ANON_KEY || '', {
    auth: { storageKey: 'sb-polo-auth-token', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
