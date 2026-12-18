import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { CURSOS_INDIQUE, indiqueCall } from './indiqueApi'

const mascara = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length <= 10 ? d.replace(/(\d{2})(\d{0,4})(\d{0,4})/, (_, a, b, c) => (b ? `(${a}) ${b}${c ? '-' + c : ''}` : a)) : d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') }

/** Página pública do link de indicação: a pessoa indicada deixa os próprios dados. */
export function IndicacaoPublica() {
  const { codigo = '' } = useParams()
  const info = useQuery<{ indicador: string; aberta: boolean }>({ queryKey: ['indicacao-info', codigo], queryFn: () => indiqueCall('publico_info', { codigo }), retry: 0 })
  const [f, setF] = useState({ nome: '', telefone: '', email: '', curso: '' })
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const campo = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base text-slate-900'

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErro('')
    try { await indiqueCall('publico_indicar', { codigo, nome: f.nome, telefone: f.telefone, email: f.email || undefined, curso: f.curso || undefined }); setOk(true) }
    catch (err) { setErro((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-dvh bg-[#eef0f7] flex flex-col items-center px-4 py-8" style={{ colorScheme: 'light' }}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lg text-slate-900">
        <div className="bg-[#0d1431] px-6 py-6 text-center"><img src="/email/logo-ficv.png" alt="Faculdade Internacional Cidade Viva" className="mx-auto w-44" /></div>
        <div className="p-6">
          {info.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
            : info.error ? <p className="py-8 text-center text-sm text-slate-600">{(info.error as Error).message}</p>
            : ok ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
                <p className="text-lg font-bold">Recebemos seus dados!</p>
                <p className="text-sm text-slate-600">Nossa equipe vai entrar em contato pelo WhatsApp para falar sobre a graduação na FICV. Obrigado pela indicação de {info.data?.indicador}.</p>
              </div>
            ) : !info.data?.aberta ? <p className="py-8 text-center text-sm text-slate-600">Esta campanha não está aberta no momento.</p> : (
              <form onSubmit={enviar} className="space-y-3">
                <p className="text-xl font-extrabold text-[#0d1431]">Você foi indicado(a)!</p>
                <p className="text-sm text-slate-600"><b>{info.data.indicador}</b>, aluno(a) da FICV, indicou você para estudar na Faculdade Internacional Cidade Viva. Deixe seus dados e nossa equipe entra em contato.</p>
                <input required className={campo} placeholder="Seu nome completo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
                <input required inputMode="tel" className={campo} placeholder="Seu WhatsApp, com DDD" value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascara(e.target.value) })} />
                <input type="email" className={campo} placeholder="Seu e-mail (opcional)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
                <select className={campo} value={f.curso} onChange={(e) => setF({ ...f, curso: e.target.value })}>
                  <option value="">Curso de interesse (opcional)</option>
                  {CURSOS_INDIQUE.map((c) => <option key={c}>{c}</option>)}
                </select>
                {erro && <p className="text-sm text-red-600">{erro}</p>}
                <button disabled={busy} className="w-full rounded-lg bg-[#E9B64A] px-4 py-3 text-base font-bold text-[#0d1431] disabled:opacity-60">{busy ? 'Enviando...' : 'Quero saber mais'}</button>
                <p className="text-[11px] text-slate-500">Usamos seus dados só para entrar em contato sobre os cursos da FICV.</p>
              </form>
            )}
        </div>
      </div>
    </div>
  )
}
