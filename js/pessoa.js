// @ts-check
// Perfil de outra pessoa (pessoa.html?id=...): foto, grau, bio e cidade (se o perfil for aberto),
// insígnias (se a pessoa mostra), o estudo do tarô, companheiros em comum, as publicações do mural e
// os botões de companhia (adicionar, aceitar, conversar, desfazer, bloquear). Vem de perfil_de().
import { authMessage, avatar, el, ajustarNavegacao, formatDate, gradeLabel, icon, requireSession, sb, setGradeAccent, toast } from "./sb.js";
import { selo, vazio } from "./ui.js";
import { INSIGNIAS, nomeInsignia } from "./oficio.js";
import { botaoCompanhia, CONQUISTAS_TARO } from "./social.js";
import { montarMural } from "./mural.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const id = new URLSearchParams(location.search).get("id");

function acoes(p, redesenhar) {
  if (p.relacao === "eu") {
    return el("div", { class: "item-acoes" },
      el("p", { class: "ajuda" }, "É assim que os outros membros veem o seu perfil."),
      el("a", { class: "btn btn-linha btn-pequeno", href: "perfil.html#visibilidade" }, "Ajustar o que aparece"));
  }
  const menu = el("details", { class: "mural-menu pessoa-menu" },
    el("summary", { "aria-label": "Mais opções" }, "⋯"),
    el("div", { class: "mural-menu-itens" },
      p.relacao === "companheiro" && el("button", { type: "button", class: "link", onclick: async () => {
        if (!confirm(`Desfazer a companhia com ${p.nome}?`)) return;
        const { error } = await sb.rpc("companheiro_desfazer", { p_outro: p.id });
        if (error) return toast(authMessage(error), "erro");
        p.relacao = "nenhuma"; toast("Companhia desfeita."); redesenhar();
      } }, "Desfazer companhia"),
      el("button", { type: "button", class: "link", onclick: async () => {
        const bloquear = p.relacao !== "bloqueado";
        if (bloquear && !confirm(`Bloquear ${p.nome}? A pessoa deixa de ver você no mural e na busca, e vocês não conversam a dois.`)) return;
        const { error } = await sb.rpc("bloquear", { p_outro: p.id, p_bloquear: bloquear });
        if (error) return toast(authMessage(error), "erro");
        p.relacao = bloquear ? "bloqueado" : "nenhuma";
        toast(bloquear ? "Pessoa bloqueada." : "Bloqueio desfeito."); redesenhar();
      } }, p.relacao === "bloqueado" ? "Desbloquear" : "Bloquear")));
  return el("div", { class: "item-acoes" },
    p.relacao !== "bloqueado" && botaoCompanhia(p, () => redesenhar()),
    p.relacao === "recebido" && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
      const { error } = await sb.rpc("companheiro_responder", { p_de: p.id, p_aceitar: false });
      if (error) return toast(authMessage(error), "erro");
      p.relacao = "nenhuma"; redesenhar();
    } }, "Recusar"),
    p.relacao === "companheiro" && el("a", { class: "btn btn-linha btn-pequeno", href: `conversa.html#com-${p.id}` }, icon("conversar", "16"), "Mensagem"),
    menu);
}

function insignias(p) {
  const lista = [];
  const vistas = new Set();
  for (const b of p.insignias ?? []) {
    if (vistas.has(b.code)) continue;
    vistas.add(b.code);
    const nome = CONQUISTAS_TARO[b.code]?.nome ?? nomeInsignia(b.code);
    const desc = CONQUISTAS_TARO[b.code]?.desc ?? INSIGNIAS[b.code]?.desc ?? "";
    lista.push(el("li", { class: "taro-conquista ganha", title: desc },
      el("span", { class: "taro-conquista-marca", "aria-hidden": "true" }, "✶"),
      el("span", {}, el("strong", {}, nome), el("span", { class: "ajuda" }, formatDate(b.earned_at)))));
  }
  return lista.length ? el("ul", { class: "taro-conquistas" }, lista) : null;
}

function render(p, me) {
  const numero = (n, rotulo) => el("li", {}, el("strong", {}, String(n)), el("span", { class: "ajuda" }, rotulo));
  const redesenhar = () => render(p, me);
  const ins = insignias(p);
  app.replaceChildren(el("div", { class: "pessoa" },
    el("header", { class: "pessoa-cabeca" },
      el("div", { class: "pessoa-foto" }, avatar({ name: p.nome, avatar_path: p.avatar_path }, "l"),
        el("span", { class: "pessoa-selo" }, selo(p.grau, 36))),
      el("div", { class: "pessoa-dados" },
        el("h1", {}, p.nome),
        el("p", { class: "secundario" }, [gradeLabel(p.grau), p.equipe && "Equipe", p.fundador && "Fundação",
          `na Ágora desde ${new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(p.desde))}`].filter(Boolean).join(" · ")),
        p.cidade && el("p", { class: "ajuda" }, p.cidade),
        p.instagram && el("p", { class: "ajuda" }, "Instagram: ", el("a", { class: "link", href: `https://instagram.com/${encodeURIComponent(p.instagram.replace(/^@/, ""))}`, target: "_blank", rel: "noopener" }, `@${p.instagram.replace(/^@/, "")}`)),
        acoes(p, redesenhar))),
    p.bio && el("p", { class: "prosa pessoa-bio" }, p.bio),
    !p.aberto && p.relacao !== "eu" && el("p", { class: "ajuda" }, "Perfil reservado: foto, bio e cidade só aparecem se a pessoa abrir o perfil."),
    el("ul", { class: "pessoa-numeros" },
      numero(p.companheiros, p.companheiros === 1 ? "companheiro" : "companheiros"),
      p.relacao !== "eu" && numero(p.em_comum, "em comum"),
      numero(p.publicacoes, p.publicacoes === 1 ? "publicação" : "publicações"),
      numero(`${p.tarot_estudadas}/22`, "lâminas do tarô")),
    ins && el("section", { class: "bloco", "aria-labelledby": "t-ins" }, el("h2", { id: "t-ins" }, "Insígnias e conquistas"), ins),
    p.relacao !== "bloqueado" && el("section", { class: "bloco", "aria-labelledby": "t-mural" },
      el("h2", { id: "t-mural" }, "No mural"),
      montarMural({ me, autor: p.id, compor: false }).raiz)));
  document.title = `${p.nome} · Ágora`;
}

try {
  if (!id) throw new Error("Perfil não encontrado.");
  const [m, p] = await Promise.all([sb.rpc("my_profile"), sb.rpc("perfil_de", { p_id: id })]);
  if (m.error) throw m.error;
  if (p.error) throw p.error;
  if (!p.data) throw new Error("Perfil não encontrado.");
  setGradeAccent(m.data.grade_level);
  ajustarNavegacao(m.data);
  render(p.data, m.data);
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "conversa.html", label: "Voltar à conversa" } }));
} finally {
  app.removeAttribute("aria-busy");
}
