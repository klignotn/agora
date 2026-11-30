// Leitura de um Caderno no portal (caderno.html?id=…): o texto vem de caderno(id), que só
// entrega a quem pode abrir o subgrau. Índice das seções, capitular, tabelas e as ações do fim.
import { authMessage, el, gradeLabel, icon, openFile, ajustarNavegacao, requireSession, sb, setGradeAccent } from "./sb.js";
import { markdown } from "./markdown.js";
import { caixaPergunta } from "./perguntar.js";
import { revelar, romano, vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const id = new URLSearchParams(location.search).get("id");

function render(c, me) {
  const { nos, secoes } = markdown(c.body ?? "");
  // O primeiro parágrafo (antes da primeira seção) é a abertura: grau, subgrau, quando ler.
  let abertura = null;
  if (nos[0]?.tagName === "P") abertura = nos.shift();
  // Capitular no primeiro parágrafo de texto corrido.
  nos.find((n) => n.tagName === "P")?.classList.add("capitular");
  // Romanos dourados nos títulos das seções.
  let k = 0;
  for (const n of nos) if (n.tagName === "H2") { k += 1; n.prepend(el("span", { class: "romano", "aria-hidden": "true" }, romano(k))); n.classList.add("titulo-secao"); }

  const indice = el("nav", { class: "caderno-indice", "aria-label": "Neste caderno" },
    el("p", { class: "rotulo" }, "Neste caderno"),
    el("ol", {}, secoes.map((s, i) => el("li", {}, el("a", { href: `#${s.id}` }, el("span", { class: "romano", "aria-hidden": "true" }, romano(i + 1)), s.titulo)))));

  const tipo = c.kind === "instrucao" ? `Caderno de ${c.code ?? "Instrução"}` : `Caderno ${c.code ?? ""}`;
  document.title = `${tipo} · ${c.title} · Ágora`;
  app.replaceChildren(el("article", { class: "caderno" },
    el("header", { class: "caderno-cabeca" },
      el("p", { class: "rotulo" }, `${gradeLabel(c.grade_level)}${c.subgrade_position ? ` · subgrau ${c.grade_level}.${c.subgrade_position}` : ""}`),
      el("h1", {}, el("span", { class: "caderno-tipo" }, tipo), c.title),
      abertura && el("p", { class: "caderno-abertura" }, ...abertura.childNodes),
      el("div", { class: "filete-ouro", role: "presentation" })),
    el("div", { class: "caderno-grade" },
      el("aside", { class: "caderno-lado" },
        el("details", { class: "caderno-indice-movel" }, el("summary", {}, "Neste caderno", icon("abrir", "16")), indice.cloneNode(true)),
        el("div", { class: "caderno-indice-fixo" }, indice)),
      el("div", { class: "caderno-texto" }, nos,
        el("footer", { class: "caderno-fim" },
          el("div", { class: "item-acoes" },
            c.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", c.pdf_path); sb.rpc("log_text_open", { p_text: c.id, p_kind: "pdf" }).then(() => {}, () => {}); } }, icon("arquivo", "16"), "Baixar o PDF"),
            c.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", c.audio_path); sb.rpc("log_text_open", { p_text: c.id, p_kind: "audio" }).then(() => {}, () => {}); } }, icon("audio", "16"), "Ouvir o áudio"),
            el("a", { class: "btn btn-pequeno", href: "perfil.html#diario-grau" }, icon("escrever", "16"), "Escrever no diário"),
            el("a", { class: "btn btn-linha btn-pequeno", href: `portal.html#sub-${c.grade_level}-${c.subgrade_position ?? 1}` }, "Ver as leituras do subgrau")),
          c.body_updated_at && el("p", { class: "ajuda" }, `Texto atualizado em ${new Date(c.body_updated_at).toLocaleDateString("pt-BR")}.`),
          caixaPergunta({ me, fonte: "caderno", ref: c.id }))))));
  for (const s of app.querySelectorAll(".caderno-texto > h2, .caderno-texto > p, .caderno-texto > blockquote, .caderno-texto > .tabela-caderno-rolagem")) s.classList.add("revela");
  revelar(app);
  // Fecha o índice do celular ao escolher uma seção.
  app.querySelector(".caderno-indice-movel")?.addEventListener("click", (e) => { if (e.target.closest("a")) e.currentTarget.open = false; });
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

try {
  if (!id) throw new Error("Caderno não informado.");
  const [{ data: me }, { data, error }] = await Promise.all([sb.rpc("my_profile"), sb.rpc("caderno", { p_id: id })]);
  if (me) { setGradeAccent(me.grade_level); ajustarNavegacao(me); }
  if (error) throw error;
  if (!data?.body) {
    app.replaceChildren(vazio({ nivel: data?.grade_level ?? 0, texto: "Este Caderno ainda não está disponível para leitura no portal.", acao: { href: "portal.html", label: "Voltar ao portal" } }));
  } else render(data, me);
} catch (err) {
  app.replaceChildren(vazio({ nivel: 0, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
