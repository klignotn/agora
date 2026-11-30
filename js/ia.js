// Análise por IA (Edge Function "analisar-diario"): botão trancado para quem não assina,
// consentimento na primeira vez, limite do mês e a leitura assinada abaixo do registro.
import { authMessage, el, icon, praticaLiberada, sb, toast } from "./sb.js";
import { MOCK } from "./ui.js";

let status = null;

/** { ok, reason, used, limit, consent_at, grade } — sem gastar análise. */
export async function iaStatus(force = false) {
  if (status && !force) return status;
  const { data } = await sb.rpc("my_ai_status");
  status = data ?? { ok: false, reason: "A análise por IA está indisponível agora.", used: 0, limit: 20 };
  return status;
}

const ASSINATURAS = {
  registro: "Leitura do oniromante da Ágora · IA",
  sintese: "Síntese do mês pelo oniromante da Ágora · IA",
  anotacoes: "Leitura das anotações · IA",
  pergunta: "Resposta a partir do texto · IA",
};

/** A leitura da IA, com a assinatura e a opção de apagar. */
export function renderAnalise(a, { onDelete } = {}) {
  const box = el("div", { class: "analise-ia" },
    el("p", { class: "rotulo" }, ASSINATURAS[a.kind] ?? ASSINATURAS.registro),
    ...String(a.body).split(/\n{2,}/).map((p) => el("p", {}, p.trim())),
    el("p", { class: "analise-rodape" },
      el("span", {}, new Date(a.created_at).toLocaleDateString("pt-BR")),
      a.id && el("button", { type: "button", class: "link", onclick: async () => {
        if (!confirm("Apagar esta leitura?")) return;
        const { error } = await sb.from("journal_analyses").delete().eq("id", a.id);
        if (error) return toast(authMessage(error), "erro");
        box.remove();
        onDelete?.();
      } }, "apagar leitura")));
  return box;
}

export function pedirConsentimento() {
  return new Promise((resolve) => {
    const dlg = el("dialog", { class: "largo", "aria-labelledby": "t-consent" },
      el("form", { method: "dialog", class: "dialogo" },
        el("h2", { id: "t-consent" }, "Análise por IA"),
        el("p", {}, "A leitura é feita pela API da Anthropic (modelo Claude). Vai para lá só o texto do registro que você pedir para analisar, o seu grau e subgrau e, na síntese do mês, as etiquetas do mês. Nunca o seu nome, e-mail ou contato."),
        el("p", { class: "secundario" }, "A leitura fica guardada no seu diário, só para você. A equipe não tem acesso. Você pode apagar cada leitura e retirar este consentimento quando quiser, em Meus dados."),
        el("p", { class: "secundario" }, "É uma leitura simbólica, não um conselho médico ou psicológico. Em sofrimento intenso, ligue para o CVV: 188, 24 horas, gratuito."),
        el("div", { class: "dialogo-acoes" },
          el("button", { type: "button", class: "btn btn-linha", onclick: () => { dlg.close(); resolve(false); } }, "Agora não"),
          el("button", { type: "button", class: "btn", onclick: async () => {
            const { error } = await sb.rpc("set_ai_consent", { p_on: true });
            if (error) { toast(authMessage(error), "erro"); return; }
            status = null;
            dlg.close();
            resolve(true);
          } }, "Concordo e quero a leitura"))));
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  });
}

async function chamar(payload) {
  if (MOCK) {
    await new Promise((r) => setTimeout(r, 900));
    return {
      id: null, kind: payload.kind, created_at: new Date().toISOString(), model: "exemplo",
      body: payload.kind === "anotacoes"
        ? "Este é um exemplo de leitura (modo de exemplo, sem chamar a IA).\n\nAs duas anotações se encontram no limiar: Ísis aparece na lua cheia, Ártemis pede um lugar próprio. As duas falam da passagem do Grau I.\n\nO que, nas suas anotações, é da fonte e o que já é leitura sua?"
        : "Este é um exemplo de leitura (modo de exemplo, sem chamar a IA).\n\nO sonho tem a forma de um somnium: imagens que pedem interpretação, ligadas ao limiar do Grau I. A água e a porta aparecem de novo, como em registros anteriores.\n\nQue porta você ainda mantém entreaberta?",
    };
  }
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/analisar-diario`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Não foi possível fazer a leitura agora.");
  return data;
}

/**
 * Botão de análise. Sem assinatura (ou no Grau 0): aparece trancado, com o motivo.
 * payload: { kind, entry_id? , month? }. onResult(analise) recebe a leitura salva.
 */
export function botaoIA({ label = "Analisar", payload, onResult, me }) {
  const liberado = Boolean(me?.subscribed) && praticaLiberada(me);
  if (!liberado) {
    const motivo = !praticaLiberada(me) ? "A análise por IA começa no Grau I." : "A análise por IA é exclusiva para assinantes.";
    return el("span", { class: "ia-trancado" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-disabled": "true",
        onclick: () => toast(motivo, "erro") }, icon("cadeado", "16"), `${label} · para assinantes`),
      praticaLiberada(me) && el("a", { class: "link link-ouro", href: "assinar.html" }, "Assinar"));
  }
  if (!payload) return el("button", { type: "button", class: "btn btn-linha btn-pequeno", disabled: true }, icon("ler", "16"), `${label} · registre primeiro`);
  const botao = el("button", { type: "button", class: "btn btn-linha btn-pequeno ia-botao", onclick: async () => {
    const s = await iaStatus();
    if (!s.consent_at && !(await pedirConsentimento())) return;
    const st = await iaStatus(true);
    if (!st.ok && st.reason) return toast(st.reason, "erro");
    botao.disabled = true;
    const antes = [...botao.childNodes];
    botao.textContent = "Lendo…";
    try {
      const a = await chamar(payload);
      status = null;
      onResult?.(a);
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      botao.disabled = false;
      botao.replaceChildren(...antes);
    }
  } }, icon("ler", "16"), label);
  return botao;
}
