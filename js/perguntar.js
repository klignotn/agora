// @ts-check
// "Pergunte ao texto": uma pergunta sobre a leitura aberta (do arquivo das leituras ou de um Caderno),
// respondida pela IA a partir do próprio texto. Usa a Edge Function analisar-diario (kind "pergunta"),
// com o mesmo consentimento e a mesma cota mensal da análise do diário. A resposta fica guardada só
// para a pessoa, junto das outras leituras da IA.
import { el, icon, praticaLiberada, sb, toast } from "./sb.js";
import { iaStatus, pedirConsentimento, renderAnalise } from "./ia.js";
import { MOCK } from "./ui.js";

async function perguntar(payload) {
  if (MOCK) {
    await new Promise((r) => setTimeout(r, 900));
    return {
      id: null, kind: "pergunta", created_at: new Date().toISOString(), model: "exemplo", pergunta: payload.pergunta,
      body: "Este é um exemplo de resposta (modo de exemplo, sem chamar a IA).\n\nO texto responde no trecho \"abraça todas as horas\": para Sêneca, o tempo é a única coisa que é de fato nossa, e perdê-lo por negligência é a perda mais vergonhosa. O resto é contexto: a carta abre a coleção e dá o tom das outras.\n\nEm que parte do seu dia o tempo ainda escorre?",
    };
  }
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/analisar-diario`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ kind: "pergunta", ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Não foi possível responder agora.");
  return data;
}

/**
 * A caixa da pergunta. fonte: "leitura" (ref = data AAAA-MM-DD) ou "caderno" (ref = id do Caderno).
 * Quem não assina (ou ainda está no Grau 0) vê a caixa trancada, com o motivo.
 */
export function caixaPergunta({ me, fonte, ref, assinarHref = "assinar.html" }) {
  const liberado = Boolean(me?.subscribed) && praticaLiberada(me);
  const id = `pergunta-${fonte}-${String(ref).replace(/[^\w-]/g, "")}`;
  if (!liberado) {
    return el("div", { class: "pergunta-texto trancada" },
      el("p", { class: "rotulo" }, icon("cadeado", "16"), " Pergunte ao texto"),
      el("p", { class: "secundario" }, !praticaLiberada(me)
        ? "Perguntar ao texto começa no Grau I."
        : "Quem assina pode fazer uma pergunta sobre a leitura e receber uma resposta apoiada no próprio texto. "),
      praticaLiberada(me) && el("a", { class: "link link-ouro", href: assinarHref }, "Assinar"));
  }
  const campo = el("textarea", { id, rows: "3", maxlength: "600", placeholder: "Ex.: o que o autor quer dizer com…" });
  const respostas = el("div", { class: "pergunta-respostas", "aria-live": "polite" });
  const botao = el("button", { type: "submit", class: "btn btn-linha btn-pequeno" }, icon("ler", "16"), "Perguntar");
  const form = el("form", { class: "pergunta-texto", onsubmit: async (e) => {
    e.preventDefault();
    const pergunta = campo.value.trim();
    if (pergunta.length < 5) { toast("Escreva a sua pergunta.", "erro"); campo.focus(); return; }
    const s = await iaStatus();
    if (!s.consent_at && !(await pedirConsentimento())) return;
    const st = await iaStatus(true);
    if (!st.ok && st.reason) { toast(st.reason, "erro"); return; }
    botao.disabled = true;
    botao.textContent = "Lendo o texto…";
    try {
      const a = await perguntar({ fonte, ref, pergunta });
      respostas.prepend(el("div", { class: "pergunta-par" },
        el("p", { class: "pergunta-feita" }, el("span", { class: "rotulo" }, "Sua pergunta"), el("span", {}, pergunta)),
        renderAnalise({ ...a, kind: "pergunta" })));
      campo.value = "";
      await iaStatus(true);
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      botao.disabled = false;
      botao.replaceChildren(icon("ler", "16"), "Perguntar");
    }
  } },
    el("label", { class: "rotulo", for: id }, "Pergunte ao texto"),
    el("p", { class: "ajuda" }, "A resposta sai do próprio texto, com o trecho em que se apoia. Conta na mesma cota mensal da leitura do diário."),
    campo,
    el("div", { class: "pergunta-acoes" }, botao),
    respostas);
  return form;
}
