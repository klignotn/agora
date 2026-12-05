// @ts-check
// Vitrine de cursos (em construção) e o convite para criadores.
import { authMessage, el, sb } from "./sb.js";
import { registrarChegada } from "./origem.js";
import { brl } from "./compra.js";

registrarChegada();
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const vitrine = /** @type {HTMLElement} */ (document.getElementById("vitrine"));
try {
  const { data, error } = await sb.rpc("vitrine_cursos");
  if (error) throw error;
  const cursos = data ?? [];
  vitrine.replaceChildren(cursos.length
    ? el("ul", { class: "vitrine" }, cursos.map((c) => el("li", {},
      el("p", { class: "rotulo" }, c.formato === "oficina" ? "Oficina" : "Curso", " · ", c.criador),
      el("h3", {}, el("a", { href: `curso.html?c=${encodeURIComponent(c.slug)}` }, c.titulo)),
      el("p", { class: "secundario" }, c.resumo),
      el("p", { class: "preco" }, brl(c.preco), c.aulas ? ` · ${c.aulas} ${c.aulas === 1 ? "aula" : "aulas"}` : ""))))
    : el("div", { class: "em-construcao" },
      el("p", {}, el("strong", {}, "Em construção. "), "Os primeiros cursos estão sendo preparados e revisados. Enquanto isso, a escada continua aberta: os graus 0 e I são gratuitos."),
      el("p", {}, el("a", { href: "entrar.html#cadastro" }, "Criar conta grátis"), " · ", el("a", { href: "fontes-do-grau-i.html" }, "Receber as fontes do Grau I"))));
} catch (err) {
  vitrine.replaceChildren(el("p", { class: "erro" }, authMessage(err)));
}

// Convite para criadores: o botão abre o formulário.
const abrir = /** @type {HTMLButtonElement} */ (document.getElementById("abrir-convite"));
const form = /** @type {HTMLFormElement} */ (document.getElementById("form-criador"));
abrir.addEventListener("click", () => {
  form.hidden = !form.hidden;
  abrir.setAttribute("aria-expanded", String(!form.hidden));
  if (!form.hidden) /** @type {HTMLInputElement} */ (document.getElementById("c-nome")).focus();
});
const { data: { session } } = await sb.auth.getSession();
if (session?.user?.email) /** @type {HTMLInputElement} */ (document.getElementById("c-email")).value = session.user.email;
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const erro = /** @type {HTMLElement} */ (document.getElementById("c-erro"));
  erro.hidden = true;
  const f = new FormData(form);
  const botao = /** @type {HTMLButtonElement} */ (form.querySelector("button[type=submit]"));
  botao.disabled = true;
  const { error } = await sb.rpc("candidatar_criador", {
    p_nome: f.get("nome"), p_email: f.get("email"), p_formato: f.get("formato"),
    p_area: f.get("area"), p_proposta: f.get("proposta"), p_links: f.get("links") ?? "",
  });
  botao.disabled = false;
  if (error) { erro.textContent = authMessage(error); erro.hidden = false; return; }
  form.hidden = true;
  abrir.hidden = true;
  /** @type {HTMLElement} */ (document.getElementById("c-ok")).hidden = false;
});
