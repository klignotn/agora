// @ts-check
// Leitura do dia aberta: o texto de hoje do ofício, para qualquer pessoa, só durante o dia.
// Vem de leitura_publica() (sem login). Com ?mock=1 usa as leituras de exemplo.
import "./publico.js";
import { PLANETAS } from "./horas.js";
import { el } from "./ui.js";
import { carregarLeitura as carregar, dataLonga, semReferenciasInternas } from "./leitura-publica.js";

const caixa = document.getElementById("leitura");
const status = document.getElementById("leitura-status");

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
  const rotulo = dados?.date ? `${dataLonga(dados.date)}${p ? `, dia ${p.artigo} ${p.simbolo} ${p.nome}` : ""}` : "";
  if (!r) {
    caixa.replaceChildren(
      el("p", { class: "rotulo" }, rotulo),
      el("p", { class: "secundario" }, "A leitura de hoje ainda não está aqui. Volte mais tarde, ou veja enquanto isso ",
        el("a", { href: "horas-planetarias.html" }, "as horas planetárias de hoje"), "."));
  } else {
    document.title = `Leitura do dia: ${r.title} · Ágora`;
    caixa.replaceChildren(
      el("p", { class: "rotulo" }, rotulo),
      semReferenciasInternas(r.context) && el("p", { class: "leitura-contexto" }, semReferenciasInternas(r.context)),
      el("h2", { class: "leitura-titulo" }, r.title),
      ...(r.body ?? "").split(/\n\s*\n/).map((t) => el("p", {}, t)),
      semReferenciasInternas(r.source) && el("p", { class: "leitura-fonte" }, semReferenciasInternas(r.source)),
      el("div", { class: "leitura-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => compartilhar(r.title) }, "Compartilhar")));
  }
} catch {
  caixa.replaceChildren(el("p", { class: "secundario" }, "Não deu para carregar a leitura agora. Tente de novo em instantes."));
} finally {
  caixa.removeAttribute("aria-busy");
}
