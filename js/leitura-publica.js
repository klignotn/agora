// A leitura do dia aberta: o texto de hoje do ofício, vindo de leitura_publica() (sem login).
// Usada na página da leitura do dia e na página de começar. Com ?mock=1 usa as leituras de exemplo.

/**
 * Frases que só fazem sentido para quem está no portal: a cena do Caderno de Instrução, o subgrau,
 * a etapa da prática, o PDF da Ágora. Na página aberta elas saem; o texto no banco não muda.
 */
const INTERNO = /Instru[çc][ãa]o [IVX]+\b|Caderno|subgrau|etapa \d|prática do Grau|PDF da Ágora/i;

/** Tira as frases internas de um contexto ou de uma fonte. Se nenhuma frase sai, devolve o texto igual. */
export function semReferenciasInternas(texto) {
  if (!texto) return "";
  // Divide só em ponto seguido de espaço e maiúscula, para não quebrar "a.C." nem "XI.2".
  const frases = texto.replace(/([.!?])\s+(?=[A-ZÀ-Ý"“])/g, "$1\u0000").split("\u0000");
  const ficam = frases.filter((f) => !INTERNO.test(f));
  return ficam.length === frases.length ? texto : ficam.join(" ").trim();
}

/** { date, planet, reading } de hoje, no fuso de Brasília. reading é null quando o dia ainda não tem texto. */
export async function carregarLeitura() {
  if (new URLSearchParams(location.search).has("mock")) {
    const { LEITURAS } = await import("../scripts/oficio/dados.js");
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const planet = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"][new Date(`${hoje}T12:00:00`).getDay()];
    const r = LEITURAS.find((l) => l.planet === planet && l.kind === "dia");
    return { date: hoje, planet, reading: r && { ...r, planet } };
  }
  const cfg = window.AGORA_CONFIG ?? {};
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/leitura_publica`, {
    method: "POST",
    headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** "2026-11-30" → "segunda-feira, 30 de novembro" (a data já vem no fuso de Brasília). */
export function dataLonga(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}
