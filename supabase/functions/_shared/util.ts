// Utilidades comuns: variáveis de ambiente, HTTP/CORS, datas e banco.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

export function db(): SupabaseClient {
  // SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm prontas nas Edge Functions.
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

// ---------- HTTP ----------

function corsHeaders(req: Request): Record<string, string> {
  // SITE_ORIGIN aceita uma lista separada por vírgulas, ex.: "https://agora.com.br,http://localhost:8000"
  const allowed = (Deno.env.get("SITE_ORIGIN") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : (allowed[0] ?? ""),
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function preflight(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export function json(req: Request, data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

// ---------- Planos e datas ----------

// A fonte dos preços. assinar.html busca os valores em GET /checkout (planosPublicos) e só usa os
// escritos no HTML se a função não responder. Os textos fixos com preço (assinar.html, index.html,
// comecar.html, js/magia.js, o email da jornada) são conferidos por precos_test.ts.
export const PLANS = {
  mensal: { price: 29.9, months: 1, asaasCycle: "MONTHLY", pixFrequency: "MONTHLY" },
  anual: { price: 299, months: 12, asaasCycle: "YEARLY", pixFrequency: "ANNUALLY" },
  // Mensal, acima do plano mensal: a diferença paga bolsas. Não aceita cupom (validacao.ts) e só
  // aparece em assinar.html com planoApoiador: true no config.js.
  apoiador: { price: 59.9, months: 1, asaasCycle: "MONTHLY", pixFrequency: "MONTHLY" },
  // Anual com o livro do grau impresso e entregue (gráfica e frete por conta da Ágora). Só aparece em
  // assinar.html com planoLivro: true no config.js.
  anual_livro: { price: 449, months: 12, asaasCycle: "YEARLY", pixFrequency: "ANNUALLY" },
  // Círculo: roda mensal com a equipe, devolutiva escrita da monografia, 1 curso por trimestre e 25%
  // de desconto nos cursos. Sem cupom (validacao.ts).
  circulo: { price: 79.9, months: 1, asaasCycle: "MONTHLY", pixFrequency: "MONTHLY" },
  circulo_anual: { price: 799, months: 12, asaasCycle: "YEARLY", pixFrequency: "ANNUALLY" },
  // Tutoria Individual VIP: tudo do Círculo e 4 encontros individuais de 1 hora por mês com alguém
  // da equipe. Fora de venda (FORA_DE_VENDA): fica aqui só para quem já assina continuar renovando.
  vip: { price: 899.9, months: 1, asaasCycle: "MONTHLY", pixFrequency: "MONTHLY" },
} as const;
export type Plan = keyof typeof PLANS;

/** Planos que não se vendem mais: nem assinatura nova nem troca para eles. Quem já assina renova. */
export const FORA_DE_VENDA: readonly Plan[] = ["vip"];

/** Preço e meses de cada plano, para a página de assinatura mostrar (GET /checkout). */
export function planosPublicos(): Record<Plan, { preco: number; meses: number }> {
  return Object.fromEntries(
    Object.entries(PLANS).map(([nome, p]) => [nome, { preco: p.price, meses: p.months }]),
  ) as Record<Plan, { preco: number; meses: number }>;
}

const TZ = "America/Sao_Paulo";

/** Data de hoje em Brasília, no formato AAAA-MM-DD. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date());
}

export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function formatBR(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

// ---------- Texto ----------

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0];
}

/** A API do WhatsApp recusa parâmetros com quebra de linha, tab ou muitos espaços seguidos. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// ---------- Comparação em tempo constante ----------

export function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}
