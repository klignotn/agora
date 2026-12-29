#!/usr/bin/env bash
# Gera um arquivo único de uma Edge Function (com os módulos de _shared) para colar no
# editor do painel do Supabase (Edge Functions → <função> → Code → Deploy updates).
# Uso: scripts/empacotar-funcao.sh checkout   →   supabase/.dist/checkout.ts
set -euo pipefail
cd "$(dirname "$0")/.."
nome="${1:?informe o nome da função, ex.: checkout}"
fonte="supabase/functions/$nome/index.ts"
[ -f "$fonte" ] || { echo "Não achei $fonte" >&2; exit 1; }
mkdir -p supabase/.dist
saida="supabase/.dist/$nome.ts"
{
  echo "// Arquivo único gerado a partir de supabase/functions (para publicar pelo painel)."
  echo "// Não edite aqui: edite os arquivos de supabase/functions e gere de novo com scripts/empacotar-funcao.sh."
  echo 'import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";'
  # Outros pacotes externos que a função usa (ex.: npm:@anthropic-ai/sdk).
  grep -hE '^import .* from "(npm|jsr|https):' "$fonte" | grep -v 'supabase-js' || true
  # Os outros módulos da própria função (ex.: checkout/avulso.ts) entram antes do index.ts.
  extras=$(find "supabase/functions/$nome" -maxdepth 1 -name '*.ts' ! -name 'index.ts' ! -name '*_test.ts' | sort)
  for parte in supabase/functions/_shared/util.ts supabase/functions/_shared/validacao.ts supabase/functions/_shared/asaas.ts supabase/functions/_shared/members.ts supabase/functions/_shared/webpush.ts supabase/functions/_shared/cliente-asaas.ts supabase/functions/_shared/repasse.ts supabase/functions/_shared/frete.ts supabase/functions/_shared/youdraw.ts supabase/functions/_shared/youdraw-pedidos.ts $extras "$fonte"; do
    echo
    echo "// ===== ${parte#supabase/functions/} ====="
    grep -v '^import ' "$parte"
  done
} > "$saida"
echo "$saida ($(wc -c < "$saida") bytes)"
