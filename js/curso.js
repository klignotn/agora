// @ts-check
// Página de um curso: o que é, as aulas (o vídeo para quem tem acesso; as abertas para todos) e a compra.
// ?c=<slug>; ?ref=criador marca a venda pelo link de quem criou.
import { authMessage, el, sb, toast } from "./sb.js";
import { registrarChegada } from "./origem.js";
import { brl, camposPagamento, dadosPagamento, pagar } from "./compra.js";
import { evento } from "./funil.js";

registrarChegada();
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const params = new URLSearchParams(location.search);
const slug = params.get("c") ?? "";
const area = /** @type {HTMLElement} */ (document.getElementById("curso"));

const video = (id, titulo) => el("div", { class: "aula-video" },
  el("iframe", { src: `https://www.youtube-nocookie.com/embed/${id}`, title: titulo, loading: "lazy", allow: "encrypted-media; picture-in-picture", allowfullscreen: true }));

/** Para os buscadores: cada curso tem o seu endereço oficial; endereço sem curso (ou só em prévia) fica fora. */
function paraBuscadores(c) {
  const poe = (seletor, tag, attrs) => { const x = document.head.querySelector(seletor) ?? document.head.appendChild(document.createElement(tag)); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); return x; };
  if (c?.status !== "publicado") { poe('meta[name="robots"]', "meta", { name: "robots", content: "noindex" }); return; }
  const url = `https://novaagora.org/curso.html?c=${encodeURIComponent(c.slug)}`, resumo = c.resumo || c.descricao.slice(0, 155);
  poe('link[rel="canonical"]', "link", { rel: "canonical", href: url });
  poe('meta[name="description"]', "meta", { name: "description", content: resumo });
  const escola = { "@type": "EducationalOrganization", "@id": "https://novaagora.org/#escola", name: "Ágora", url: "https://novaagora.org/" };
  poe("#ld-curso", "script", { id: "ld-curso", type: "application/ld+json" }).textContent = JSON.stringify({
    "@context": "https://schema.org", "@type": "Course", name: c.titulo, description: resumo, url, inLanguage: "pt-BR", provider: escola,
    creator: c.criador ? { "@type": "Person", name: c.criador.nome } : undefined,
    offers: { "@type": "Offer", category: "Paid", price: c.preco, priceCurrency: "BRL", url, availability: "https://schema.org/InStock" },
  });
}

async function carregar() {
  const { data: c, error } = await sb.rpc("curso_publico", { p_slug: slug });
  if (error) throw error;
  paraBuscadores(c);
  if (!c) {
    area.replaceChildren(el("header", { class: "pub-cabeca" }, el("h1", {}, "Curso não encontrado"),
      el("p", { class: "chamada" }, "Ele pode ter saído da vitrine. ", el("a", { href: "cursos.html" }, "Ver os cursos"))));
    return;
  }
  document.title = `${c.titulo} · Ágora`;
  const compra = el("section", { class: "compra", "aria-labelledby": "t-compra" });
  if (c.acesso) {
    compra.append(el("h2", { id: "t-compra" }, "Você tem este curso"), el("p", {}, "As aulas estão abertas abaixo."));
  } else if (c.status !== "publicado") {
    compra.append(el("h2", { id: "t-compra" }, "Prévia"), el("p", {}, "Este curso ainda não está na vitrine."));
  } else if (!c.logado) {
    compra.append(el("h2", { id: "t-compra" }, brl(c.preco)),
      el("p", {}, "Entre ou crie a conta para comprar. Assinantes têm desconto."),
      el("a", { class: "btn", href: `entrar.html?volta=${encodeURIComponent(location.pathname.slice(1) + location.search)}#cadastro` }, "Entrar para comprar"));
  } else {
    const form = el("form", { class: "formulario", novalidate: true });
    const erro = el("p", { class: "erro", role: "alert", hidden: true });
    if (c.pode_credito) {
      form.append(el("p", {}, "Seu plano inclui um curso por trimestre. ",
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          const { error: e2 } = await sb.rpc("resgatar_curso_com_credito", { p_slug: slug });
          if (e2) return toast(authMessage(e2), "erro");
          toast("Curso liberado.");
          await carregar();
        } }, "Usar o curso do trimestre")));
    }
    form.append(camposPagamento(), erro, el("button", { class: "btn", type: "submit" }, `Comprar por ${brl(c.preco_para_mim)}`));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      erro.hidden = true;
      evento("curso_checkout");
      try {
        await pagar({ tipo: "curso", curso: slug, ref: params.get("ref") === "criador" ? "criador" : undefined, ...dadosPagamento(form) });
      } catch (err) {
        erro.textContent = /** @type {Error} */ (err).message;
        erro.hidden = false;
      }
    });
    compra.append(el("h2", { id: "t-compra" }, brl(c.preco_para_mim),
      c.desconto_pct ? el("small", {}, ` (${c.desconto_pct}% de desconto do seu plano; preço cheio ${brl(c.preco)})`) : ""), form);
  }
  area.replaceChildren(
    el("header", { class: "pub-cabeca" },
      el("p", { class: "rotulo" }, c.formato === "oficina" ? "Oficina" : "Curso", " · ", c.criador?.nome ?? "Ágora"),
      el("h1", {}, c.titulo),
      el("p", { class: "chamada" }, c.resumo)),
    el("section", { class: "pub-artigo" },
      c.descricao ? c.descricao.split(/\n{2,}/).map((p) => el("p", {}, p)) : null,
      c.criador?.bio ? el("p", { class: "secundario" }, el("strong", {}, "Quem ensina: "), c.criador.bio) : null,
      el("h2", {}, "Aulas"),
      el("ol", { class: "aulas" }, c.aulas.map((a) => el("li", {},
        el("h3", {}, a.titulo, a.duracao_min ? el("small", { class: "secundario" }, ` · ${a.duracao_min} min`) : "", a.aberta ? el("small", { class: "secundario" }, " · aberta") : ""),
        a.descricao ? el("p", { class: "secundario" }, a.descricao) : null,
        a.youtube_id ? video(a.youtube_id, a.titulo) : null)))),
    compra,
    el("p", { class: "secundario" }, "Compra única, sem renovação. Até 7 dias depois do pagamento, você pede o reembolso integral. ", el("a", { href: "cursos.html" }, "Ver a vitrine")));
}

try {
  await carregar();
} catch (err) {
  area.replaceChildren(el("p", { class: "erro" }, authMessage(err)));
}
