// POST /analisar-diario: leitura de um registro do diário, síntese do mês ou leitura das
// anotações do grau, pela API da Anthropic. Exclusivo para assinantes do Grau I em diante,
// com consentimento (profiles.ai_consent_at) e no máximo 20 análises por mês.
//
// Corpo: { kind: "registro", entry_id } | { kind: "sintese", month: "AAAA-MM" } | { kind: "anotacoes" }
//      | { kind: "pergunta", fonte: "leitura" | "caderno", ref: data AAAA-MM-DD ou id do Caderno, pergunta }
// Resposta: { id, body, model, created_at } ou { error }.
//
// Só vão para a API: o texto do registro (ou do mês, ou das anotações, ou a leitura e a pergunta), o
// grau, o subgrau, a palavra e a pergunta do grau e, na síntese, as etiquetas do mês. Nunca nome,
// e-mail ou contato.
// ANTHROPIC_API_KEY fica só nas variáveis da Edge Function no Supabase.
import Anthropic from "npm:@anthropic-ai/sdk@1.8.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { db, env, json, preflight, today } from "../_shared/util.ts";

const MODEL = "claude-sonnet-5-5";

const TIPOS: Record<string, string> = {
  somnium: "somnium (sonho enigmático, que pede interpretação)",
  visio: "visio (visão que se cumpre como foi vista)",
  oraculum: "oraculum (alguém de autoridade revela ou aconselha)",
  insomnium: "insomnium (eco das preocupações do dia, sem presságio)",
  visum: "visum (aparição entre a vigília e o sono)",
};

function oniromante(g: Gate): string {
  return `Você é o oniromante da Ágora. O membro está no Grau ${g.grade}, céu de ${g.sphere}, subgrau ${g.subgrade ?? "—"}; palavra do grau ${g.word ?? "—"}; pergunta do grau ${g.question ?? "—"}. Leia o registro dentro da tradição: os cinco tipos de sonho de Macróbio, a Oneirocritica de Artemidoro, Sinésio, as correspondências da esfera em Agrippa e a leitura de símbolos de Jung. Identifique o tipo de sonho, os símbolos e os presságios, relacione-os ao céu e às leituras do grau, aponte o que se repete no histórico e diga o que o sonho ou a visão pede ao membro na prática. Termine com uma pergunta para o diário.
Não marque datas nem anuncie morte, doença ou tragédia. Não recomende jejum, privação de sono, substâncias ou aumentar a prática de forma brusca.
Se o membro relatar medo intenso, paralisia do sono que se repete, sensação de ser perseguido ou atacado, ou sofrimento forte: acolha primeiro, oriente uma proteção tradicional simples (luz acesa, círculo, a oração da tradição dele), sugira pausar a fixação por alguns dias e falar com a equipe da Ágora. Em sofrimento intenso ou ideia de se machucar, informe o CVV (188, 24 h, gratuito).
Português do Brasil, tom sóbrio e caloroso, até 350 palavras.`;
}

function leitorDeAnotacoes(g: Gate): string {
  return `Você é um leitor da Ágora, escola livre de filosofia, religiões e esoterismo. O membro está no Grau ${g.grade}, céu de ${g.sphere}, subgrau ${g.subgrade ?? "—"}; palavra do grau ${g.word ?? "—"}; pergunta do grau ${g.question ?? "—"}. Abaixo estão as anotações que ele fez nas leituras do grau. Aponte os fios que ligam as anotações entre si e à pergunta do grau, o que é fonte e o que já é interpretação dele, e duas ou três perguntas que ajudem a escrever a monografia do grau (estrutura: a pergunta do grau e a resposta; diálogo com pelo menos duas leituras, com referência; a prática; fonte e interpretação). Não escreva a monografia por ele nem proponha um texto pronto. Português do Brasil, tom sóbrio e caloroso, até 350 palavras.`;
}

function leitorDeTexto(g: Gate): string {
  return `Você é um leitor da Ágora, escola livre de filosofia, religiões e esoterismo. O membro está no Grau ${g.grade}, céu de ${g.sphere}. Ele leu o texto abaixo e faz uma pergunta sobre ele. Responda a partir do texto: cite entre aspas o trecho em que a resposta se apoia (com a referência da fonte, quando houver) e separe com clareza o que o texto diz do que é contexto histórico ou interpretação. Se a pergunta sair do texto, diga isso e responda em poucas linhas com o que a tradição costuma dizer, sem inventar citações nem obras. Se não souber, diga que não sabe. Não dê conselho médico, jurídico ou financeiro. Termine com uma pergunta curta que leve de volta ao texto. Português do Brasil, tom sóbrio e caloroso, até 300 palavras.`;
}

type Gate = {
  ok: boolean; reason: string | null; used: number; limit: number;
  grade: number; sphere: string; subgrade: number | null; word: string | null; question: string | null;
};

type Entry = {
  id: string; kind: string; date: string; title: string | null; body: string; tags: string[];
  dream_type: string | null; intention: string | null; duration_min: number | null; intensity: number | null; felt: string | null;
};

function descreve(e: Entry): string {
  const partes = [
    `Tipo de registro: ${e.kind === "sonho" ? "sonho" : e.kind === "meditacao" ? "meditação com o sigilo" : "diário do grau"}`,
    `Data: ${e.date}`,
    e.title && `Título: ${e.title}`,
    e.dream_type && `Tipo segundo o membro: ${TIPOS[e.dream_type] ?? e.dream_type}`,
    e.intention && `Intenção da incubação: ${e.intention}`,
    e.duration_min != null && `Tempo sustentado: ${e.duration_min} min`,
    e.intensity != null && `Intensidade (1 a 5): ${e.intensity}`,
    e.tags?.length ? `Etiquetas: ${e.tags.join(", ")}` : null,
    e.kind === "meditacao" ? `O que viu: ${e.body || "—"}` : `Texto: ${e.body || "—"}`,
    e.felt && `O que sentiu: ${e.felt}`,
  ];
  return partes.filter(Boolean).join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  const sb = db();
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  const uid = auth?.user?.id;
  if (!uid) return json(req, { error: "Entre na sua conta de novo." }, 401);

  const input = await req.json().catch(() => ({}));
  const kind = ["registro", "sintese", "anotacoes", "pergunta"].includes(input?.kind) ? input.kind as string : null;
  if (!kind) return json(req, { error: "Pedido inválido." }, 400);

  const { data: gate, error: gErr } = await sb.rpc("ai_gate", { p_profile: uid });
  if (gErr || !gate) return json(req, { error: "Não foi possível verificar o acesso agora." }, 500);
  const g = gate as Gate;
  if (!g.ok) return json(req, { error: g.reason, locked: true }, 403);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(req, { error: "A análise por IA ainda não foi ligada pela equipe." }, 503);

  // ---------- Monta o pedido (só textos; nada que identifique a pessoa) ----------
  let system: string;
  let conteudo: string;
  let entryId: string | null = null;
  let month: string | null = null;
  let pergunta: string | null = null;
  let fonte: { tipo: string; ref: string; titulo: string } | null = null;
  const cols = "id, kind, date, title, body, tags, dream_type, intention, duration_min, intensity, felt";

  if (kind === "registro") {
    if (typeof input.entry_id !== "string") return json(req, { error: "Pedido inválido." }, 400);
    const { data: e } = await sb.from("journal_entries").select(cols).eq("id", input.entry_id).eq("profile_id", uid).maybeSingle();
    if (!e) return json(req, { error: "Registro não encontrado." }, 404);
    entryId = e.id;
    // Histórico recente para ver o que se repete (títulos, tipos e etiquetas).
    const { data: hist } = await sb.from("journal_entries").select("date, kind, title, tags, dream_type")
      .eq("profile_id", uid).in("kind", ["sonho", "meditacao"]).neq("id", e.id).order("date", { ascending: false }).limit(15);
    const historico = (hist ?? []).map((h) => `- ${h.date} · ${h.kind === "sonho" ? "sonho" : "meditação"}${h.title ? ` · ${h.title}` : ""}${h.dream_type ? ` · ${h.dream_type}` : ""}${h.tags?.length ? ` · ${h.tags.join(", ")}` : ""}`).join("\n");
    system = oniromante(g);
    conteudo = `${descreve(e as Entry)}\n\nHistórico recente (só títulos e etiquetas):\n${historico || "—"}`;
  } else if (kind === "sintese") {
    month = /^\d{4}-\d{2}$/.test(input.month ?? "") ? input.month : new Date().toISOString().slice(0, 7);
    const ini = `${month}-01`;
    const [y, m] = month!.split("-").map(Number);
    const fim = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const { data: es } = await sb.from("journal_entries").select(cols).eq("profile_id", uid)
      .in("kind", ["sonho", "meditacao"]).gte("date", ini).lte("date", fim).order("date");
    if (!es?.length) return json(req, { error: "Ainda não há sonhos nem meditações registrados neste mês." }, 400);
    const contagem = new Map<string, number>();
    for (const e of es) for (const t of e.tags ?? []) contagem.set(t, (contagem.get(t) ?? 0) + 1);
    const etiquetas = [...contagem].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} (${n})`).join(", ");
    system = oniromante(g) + "\nAgora a tarefa é uma síntese do mês: leia o conjunto, não cada registro em separado.";
    conteudo = `Síntese do mês ${month}.\nEtiquetas do mês: ${etiquetas || "—"}\n\n${es.map((e) => descreve(e as Entry)).join("\n\n---\n\n")}`;
    month = ini;
  } else if (kind === "pergunta") {
    // Pergunte ao texto: a leitura de um dia (até hoje) ou um Caderno que a pessoa pode abrir.
    pergunta = String(input.pergunta ?? "").trim().slice(0, 600);
    if (pergunta.length < 5) return json(req, { error: "Escreva a sua pergunta." }, 400);
    const ref = String(input.ref ?? "");
    let titulo = "", corpo = "", referencia = "";
    if (input.fonte === "leitura" && /^\d{4}-\d{2}-\d{2}$/.test(ref)) {
      const { data: d } = await sb.from("daily_readings").select("date, title, context, body, source")
        .eq("kind", "dia").eq("date", ref).lte("date", today()).maybeSingle();
      if (!d?.body) return json(req, { error: "Leitura não encontrada." }, 404);
      titulo = d.title;
      corpo = [d.context, d.body].filter(Boolean).join("\n\n");
      referencia = d.source ?? "";
    } else if (input.fonte === "caderno" && /^[0-9a-f-]{36}$/i.test(ref)) {
      // O Caderno sai pela função caderno(), com a sessão da própria pessoa: vale a mesma regra de acesso do portal.
      const comoMembro = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: c, error: cErr } = await comoMembro.rpc("caderno", { p_id: ref });
      if (cErr) return json(req, { error: cErr.message }, 403);
      if (!c?.body) return json(req, { error: "Este Caderno ainda não tem texto para perguntar." }, 404);
      titulo = c.title;
      corpo = c.body;
      referencia = `Caderno ${c.code ?? ""}`.trim();
    } else {
      return json(req, { error: "Pedido inválido." }, 400);
    }
    fonte = { tipo: input.fonte, ref, titulo };
    system = leitorDeTexto(g);
    conteudo = `Texto: ${titulo}${referencia ? ` (${referencia})` : ""}\n\n${corpo.slice(0, 60000)}\n\n---\n\nPergunta do membro: ${pergunta}`;
  } else {
    const { data: rs } = await sb.from("readings").select("id, author, title, excerpt").eq("grade_level", g.grade);
    const ids = (rs ?? []).map((r) => r.id);
    const { data: ns } = ids.length
      ? await sb.from("reading_notes").select("reading_id, body").eq("profile_id", uid).in("reading_id", ids)
      : { data: [] };
    const notas = (ns ?? []).filter((n) => n.body.trim());
    if (!notas.length) return json(req, { error: "Ainda não há anotações nas leituras deste grau." }, 400);
    const ref = new Map((rs ?? []).map((r) => [r.id, `${r.author}, ${r.title}${r.excerpt ? ` (${r.excerpt})` : ""}`]));
    system = leitorDeAnotacoes(g);
    conteudo = notas.map((n) => `Leitura: ${ref.get(n.reading_id)}\nAnotação: ${n.body}`).join("\n\n---\n\n");
  }

  // ---------- Chamada à API ----------
  const client = new Anthropic({ apiKey });
  let texto = "";
  let modelo = MODEL;
  try {
    // fallbacks "default": se o modelo recusar, a própria API tenta de novo num modelo de reserva.
    const resp = await client.beta.messages.create({
      model: MODEL,
      // O raciocínio (adaptativo, ligado por padrão no Sonnet 5.5) conta dentro deste teto; com 4000
      // a leitura podia sair cortada. 16000 ainda cabe numa chamada sem streaming.
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: conteudo }],
    });
    if (resp.stop_reason === "refusal") {
      return json(req, { error: "A leitura não pôde ser feita para este registro. Se precisar conversar, a equipe da Ágora está aqui; em sofrimento intenso, ligue para o CVV (188, 24 h, gratuito)." }, 422);
    }
    if (resp.stop_reason === "max_tokens") {
      // Leitura cortada no meio: melhor não guardar pela metade.
      console.error("analisar-diario: resposta cortada em max_tokens", resp.usage);
      return json(req, { error: "A leitura ficou longa demais e foi interrompida. Tente de novo." }, 502);
    }
    modelo = resp.model ?? MODEL;
    texto = resp.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n").trim();
  } catch (err) {
    console.error("analisar-diario: erro da API", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    if (err instanceof Anthropic.RateLimitError) return json(req, { error: "Muitas leituras ao mesmo tempo. Tente de novo em alguns minutos." }, 429);
    return json(req, { error: "Não foi possível fazer a leitura agora. Tente de novo mais tarde." }, 502);
  }
  if (!texto) return json(req, { error: "A leitura voltou vazia. Tente de novo." }, 502);

  const { data: salvo, error: sErr } = await sb.from("journal_analyses")
    .insert({ profile_id: uid, entry_id: entryId, month, kind, body: texto, model: modelo, ...(kind === "pergunta" ? { pergunta, fonte } : {}) })
    .select(kind === "pergunta" ? "id, entry_id, month, kind, body, model, created_at, pergunta, fonte" : "id, entry_id, month, kind, body, model, created_at").single();
  if (sErr) {
    console.error("analisar-diario: não salvou", sErr);
    return json(req, { body: texto, model: modelo, created_at: new Date().toISOString() });
  }
  return json(req, salvo);
});
