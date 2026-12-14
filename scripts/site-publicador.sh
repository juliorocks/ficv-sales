#!/usr/bin/env bash
# Roda NO SERVIDOR (cron, 1x por minuto). Se o painel pediu publicação (site_publicacoes.status='pendente'),
# gera o site com o build.mjs (em contêiner Node, o servidor não tem Node) e troca a pasta servida pelo Caddy.
# Instalação: feita por `scripts/deploy-aws.sh <amb> sitepublico` (copia este arquivo e o gerador, registra o cron).
set -uo pipefail
STACK="$HOME/ficv-stack"; GER="$STACK/site-gerador"; DEST="$STACK/site-publico"
exec 9>/tmp/site-publicador.lock; flock -n 9 || exit 0
q() { sudo docker exec -i supabase-db psql -U supabase_admin -d postgres -tA -v ON_ERROR_STOP=1 -c "$1"; }
ID=$(q "UPDATE public.site_publicacoes SET status='gerando', iniciado_em=now() WHERE id=(SELECT id FROM public.site_publicacoes WHERE status='pendente' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id;" | grep -E '^[0-9]+$' | head -1)
[ -n "$ID" ] || exit 0
set -a; . "$GER/ambiente"; set +a   # API_URL, SITE_URL, NOINDEX, MATRICULA_BASE
ANON=$(grep '^ANON_KEY=' "$STACK/.env" | cut -d= -f2-); SERVICE=$(grep '^SERVICE_ROLE_KEY=' "$STACK/.env" | cut -d= -f2-)
OUT=$(mktemp -d "$STACK/.site-novo.XXXX"); chmod 755 "$OUT"
LOG=$(sudo docker run --rm -u 0 -v "$GER:/g:ro" -v "$OUT:/o" -e SUPABASE_URL="$API_URL" -e SERVICE_KEY="$SERVICE" -e ANON_KEY="$ANON" \
  -e SITE_URL="$SITE_URL" -e NOINDEX="${NOINDEX:-0}" -e MATRICULA_BASE="$MATRICULA_BASE" -e MATRICULA_PADRAO="${MATRICULA_PADRAO:-}" node:22-alpine node /g/build.mjs /o/site 2>&1)
RC=$?
if [ $RC -ne 0 ] || [ ! -s "$OUT/site/index.html" ]; then
  MSG=$(printf '%s' "$LOG" | tail -c 600 | sed "s/'/''/g")
  q "UPDATE public.site_publicacoes SET status='erro', concluido_em=now(), mensagem='$MSG' WHERE id=$ID;" >/dev/null
  sudo rm -rf "$OUT"; exit 1
fi
N=$(find "$OUT/site" -name '*.html' | wc -l)
sudo chown -R "$(id -u):$(id -g)" "$OUT"
rsync -a --delete "$OUT/site/" "$DEST/" && RC=0 || RC=1
sudo rm -rf "$OUT"
if [ $RC -eq 0 ]; then q "UPDATE public.site_publicacoes SET status='ok', concluido_em=now(), paginas=$N, mensagem=NULL WHERE id=$ID;" >/dev/null
else q "UPDATE public.site_publicacoes SET status='erro', concluido_em=now(), mensagem='Falha ao copiar para a pasta do site.' WHERE id=$ID;" >/dev/null; fi
