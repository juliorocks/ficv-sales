#!/usr/bin/env bash
# Audita o Histórico Escolar de TODOS os alunos de um curso com a mesma lógica da tela (notasHistorico.ts + HistoricoEscolar.tsx).
# Uso: scripts/auditoria-historico/rodar.sh direito|teologia|pos   (precisa do .env.local com VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)
set -euo pipefail
cd "$(dirname "$0")/../.."
CURSO=${1:-direito}; SAIDA=$(mktemp -d); set -a; . ./.env.local; set +a
case "$CURSO" in teologia) ARQ=teo;; pos) ARQ=pos;; *) ARQ=direito;; esac
SAIDA=$SAIDA python3 -I scripts/auditoria-historico/buscar-$CURSO.py
sed "s#/tmp/dados#$SAIDA#" scripts/auditoria-historico/auditar-$ARQ.ts > scripts/auditoria-historico/.tmp.ts
npx --yes esbuild scripts/auditoria-historico/.tmp.ts --bundle --platform=node --format=esm --outfile="$SAIDA/a.mjs" --alias:@=./src --log-level=error \
  --define:import.meta.env='{"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --external:react --external:react-dom --external:@tanstack/react-query --external:lucide-react --external:qrcode
cp "$SAIDA/a.mjs" ./__aud.mjs; node ./__aud.mjs "$SAIDA"; rm -f ./__aud.mjs scripts/auditoria-historico/.tmp.ts
