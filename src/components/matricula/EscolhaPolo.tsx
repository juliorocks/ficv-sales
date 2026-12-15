// Escolha do polo onde o aluno vai estudar (e fazer provas presenciais): busca pelo CEP e mostra os mais próximos.
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, MapPin } from 'lucide-react'

export type PoloOpcao = { codigo: string; nome: string; cidade: string | null; uf: string | null; lat: number | null; lng: number | null; endereco: string | null }
type Local = { lat: number | null; lng: number | null; cidade: string | null; uf: string | null }

const maskCep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2')
const norm = (s: string | null) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const km = (a: Local, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180, dLat = r(b.lat - a.lat!), dLng = r(b.lng - a.lng!)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat!)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

async function localDoCep(cep: string): Promise<Local | null> {
  const d = cep.replace(/\D/g, '')
  let cidade: string | null = null, uf: string | null = null
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cep/v2/${d}`)
    if (r.ok) {
      const j = await r.json(); cidade = j.city ?? null; uf = j.state ?? null
      const c = j.location?.coordinates
      if (c && Number(c.latitude) && Number(c.longitude)) return { lat: Number(c.latitude), lng: Number(c.longitude), cidade, uf }
    }
  } catch { /* tenta a próxima */ }
  try {
    const r = await fetch(`https://cep.awesomeapi.com.br/json/${d}`)
    if (r.ok) { const j = await r.json(); cidade = cidade ?? j.city ?? null; uf = uf ?? j.state ?? null; if (Number(j.lat) && Number(j.lng)) return { lat: Number(j.lat), lng: Number(j.lng), cidade, uf } }
  } catch { /* tenta a próxima */ }
  if (!cidade) {
    try { const j = await fetch(`https://viacep.com.br/ws/${d}/json/`).then(x => x.json()); if (!j.erro) { cidade = j.localidade ?? null; uf = j.uf ?? null } } catch { /* sem local */ }
  }
  return cidade || uf ? { lat: null, lng: null, cidade, uf } : null
}

export function EscolhaPolo({ polos, valor, onChange, cepInicial }: { polos: PoloOpcao[]; valor: string; onChange: (codigo: string) => void; cepInicial?: string }) {
  const [cep, setCep] = useState('')
  const [local, setLocal] = useState<Local | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [semCep, setSemCep] = useState(false)
  const [todos, setTodos] = useState(false)
  const [verTodosSemCep, setVerTodosSemCep] = useState(false)

  const buscar = async (c: string) => {
    setBuscando(true); setSemCep(false); setTodos(false)
    const l = await localDoCep(c)
    setLocal(l); setSemCep(!l); setBuscando(false)
  }
  useEffect(() => { if (!cep && cepInicial && cepInicial.length === 9) { setCep(cepInicial); buscar(cepInicial) } }, [cepInicial]) // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => {
    const base = polos.map(p => {
      let dist: number | null = null
      if (local?.lat != null && p.lat != null && p.lng != null) dist = km(local, { lat: p.lat, lng: p.lng })
      const mesmaCidade = !!local && norm(p.cidade) === norm(local.cidade) && norm(p.uf) === norm(local.uf)
      const mesmaUf = !!local && norm(p.uf) === norm(local.uf)
      return { p, dist, rank: dist ?? (mesmaCidade ? 0 : mesmaUf ? 1e5 : 1e6) }
    })
    return base.sort((a, b) => a.rank - b.rank || a.p.nome.localeCompare(b.p.nome))
  }, [polos, local])

  const mostrar = local || verTodosSemCep
  const visiveis = todos || !local ? lista : lista.slice(0, 3)
  const sel = polos.find(p => p.codigo === valor)

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Encontre um polo perto de você</h2>
        <p className="text-sm text-slate-600">É no polo escolhido que você estuda e faz as provas presenciais, quando houver.</p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="block w-full sm:w-64"><span className="block text-xs font-medium text-slate-600 mb-1">CEP</span>
          <input inputMode="numeric" placeholder="00000-000" value={cep} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
            onChange={e => { const v = maskCep(e.target.value); setCep(v); if (v.length === 9) buscar(v) }} />
        </label>
        <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noreferrer" className="pb-2.5 text-sm font-semibold text-blue-700 hover:underline">Não sei o CEP</a>
        {buscando && <Loader2 className="mb-3 h-4 w-4 animate-spin text-slate-400" />}
      </div>
      {semCep && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Não encontramos esse CEP. Confira o número ou veja todos os polos.</p>}
      {!mostrar && <button type="button" onClick={() => setVerTodosSemCep(true)} className="text-sm font-semibold text-blue-700 hover:underline">Ver todos os polos</button>}
      {mostrar && (
        <div className="space-y-2">
          {local && <p className="text-xs text-slate-500">{local.lat != null ? 'Polos mais próximos do seu CEP (distância aproximada, até o centro da cidade do polo):' : `Não achamos a posição exata do CEP${local.cidade ? ` (${local.cidade}/${local.uf})` : ''}; mostramos primeiro os polos da sua região.`}</p>}
          {visiveis.map(({ p, dist }) => {
            const ativo = p.codigo === valor
            return (
              <button type="button" key={p.codigo} onClick={() => onChange(p.codigo)} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${ativo ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
                <MapPin className={`h-5 w-5 shrink-0 ${ativo ? 'text-amber-600' : 'text-slate-400'}`} />
                <span className="min-w-0 flex-1"><span className="block font-medium text-slate-900">{p.nome}</span><span className="block text-xs text-slate-500">{[p.cidade, p.uf].filter(Boolean).join(' / ')}{p.endereco ? ` · ${p.endereco}` : ''}</span></span>
                {dist != null && <span className="shrink-0 text-xs text-slate-500">~{dist < 10 ? dist.toFixed(1).replace('.', ',') : Math.round(dist)} km</span>}
                {ativo && <CheckCircle2 className="h-5 w-5 shrink-0 text-amber-600" />}
              </button>
            )
          })}
          {local && !todos && lista.length > 3 && <button type="button" onClick={() => setTodos(true)} className="text-sm font-semibold text-blue-700 hover:underline">Ver mais polos ({lista.length - 3})</button>}
          {local && todos && <button type="button" onClick={() => setTodos(false)} className="text-sm font-semibold text-blue-700 hover:underline">Mostrar só os 3 mais próximos</button>}
        </div>
      )}
      {sel && !visiveis.some(v => v.p.codigo === sel.codigo) && <p className="text-sm text-slate-700">Polo escolhido: <b>{sel.nome}</b></p>}
    </section>
  )
}
