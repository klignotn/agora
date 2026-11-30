// Leitura do dia aberta: o texto de hoje do ofício, para qualquer pessoa, só durante o dia.
// Vem de leitura_publica() (sem login). Com ?mock=1 usa as leituras de exemplo.
import "./publico.js";
import { PLANETAS } from "./horas.js";
import { el } from "./ui.js";

const caixa = document.getElementById("leitura");
const status = document.getElementById("leitura-status");
const mock = new URLSearchParams(location.search).has("mock");

/** "2026-11-30" → "segunda-feira, 30 de novembro" (a data já vem no fuso de Brasília). */
const dataLonga = (iso) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
};

async function carregar() {
  if (mock) {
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

async function compartilhar(titulo) {
  const url = `${location.origin}/leitura-do-dia.html`;
  try {
    if (navigator.share) {
      await navigator.share({ title: `Leitura do dia: ${titulo}`, text: "A leitura de hoje na Ágora (só fica aberta hoje).", url });
      return;
    }
    await navigator.clipboard.writeText(url);
    status.textContent = "Link copiado.";
  } catch (err) {
    if (err?.name !== "AbortError") status.textContent = `Não deu para compartilhar. O link é ${url}`;
  }
}

try {
  const dados = await carregar();
  const p = PLANETAS[dados?.planet];
  const r = dados?.reading;
  const rotulo = dados?.date ? `${dataLonga(dados.date)}${p ? ` · dia ${p.artigo} ${p.simbolo} ${p.nome}` : ""}` : "";
  if (!r) {
    caixa.replaceChildren(
      el("p", { class: "rotulo" }, rotulo),
      el("p", { class: "secundario" }, "A leitura de hoje ainda não está aqui. Volte mais tarde, ou veja enquanto isso ",
        el("a", { href: "horas-planetarias.html" }, "as horas planetárias de hoje"), "."));
  } else {
    document.title = `Leitura do dia: ${r.title} · Ágora`;
    caixa.replaceChildren(
      el("p", { class: "rotulo" }, rotulo),
      r.context && el("p", { class: "leitura-contexto" }, r.context),
      el("h2", { class: "leitura-titulo" }, r.title),
      ...(r.body ?? "").split(/\n\s*\n/).map((t) => el("p", {}, t)),
      r.source && el("p", { class: "leitura-fonte" }, r.source),
      el("div", { class: "leitura-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => compartilhar(r.title) }, "Compartilhar")));
  }
} catch {
  caixa.replaceChildren(el("p", { class: "secundario" }, "Não deu para carregar a leitura agora. Tente de novo em instantes."));
} finally {
  caixa.removeAttribute("aria-busy");
}
