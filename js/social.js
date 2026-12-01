// Peças sociais usadas em várias páginas: o cartão rápido de uma pessoa (com "Adicionar"), o diálogo
// de compartilhar (sala do grau, dupla ou um companheiro), a lista de atividade (avisos) e os nomes
// das conquistas de estudo. Tudo passa pelas funções do banco (perfil_de, companheiro_pedir...).
import { authMessage, avatar, el, gradeLabel, icon, sb, toast } from "./sb.js";
import { filhos } from "./ui.js";

export const pessoaHref = (id) => `pessoa.html?id=${encodeURIComponent(id)}`;

const ROMANOS = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];
export const arcano = (n) => ROMANOS[n] ?? String(n);

/** Conquistas do estudo do tarô (uma vez cada, valem em qualquer grau). */
export const CONQUISTAS_TARO = {
  tarot_primeira: { nome: "O primeiro passo", desc: "A primeira lâmina estudada até o fim.", meta: 1, conta: "estudadas" },
  tarot_sete: { nome: "Sete lâminas", desc: "Sete arcanos estudados.", meta: 7, conta: "estudadas" },
  tarot_notas: { nome: "Caderno das lâminas", desc: "Notas suas em cinco lâminas.", meta: 5, conta: "notas" },
  tarot_jornada: { nome: "A jornada completa", desc: "Do Louco ao Mundo: as 22 lâminas estudadas.", meta: 22, conta: "estudadas" },
};

/** Tempo relativo curto: "agora", "há 5 min", "há 3 h", "ontem", "12/01". */
export function quando(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 172800) return "ontem";
  if (s < 604800) return `há ${Math.floor(s / 86400)} dias`;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(new Date(iso));
}

// ---------- Companhia: o botão que muda conforme a relação ----------

const ROTULO = { nenhuma: "Adicionar", enviado: "Pedido enviado", recebido: "Aceitar pedido", companheiro: "Companheiros", bloqueado: "Bloqueado" };

/**
 * Botão de companhia para a relação atual. onMuda(novaRelacao) é chamado depois de cada ação.
 * Adicionar → pedido; pedido enviado → cancelar; recebido → aceitar; companheiros → (nada, use o menu).
 */
export function botaoCompanhia(pessoa, onMuda = () => {}) {
  const b = el("button", { type: "button", class: "btn btn-pequeno" });
  const desenhar = () => {
    const r = pessoa.relacao;
    b.className = `btn btn-pequeno${r === "nenhuma" || r === "recebido" ? "" : " btn-linha"}`;
    b.replaceChildren(r === "companheiro" ? icon("check", "16") : "", ROTULO[r] ?? "Adicionar");
    b.disabled = r === "bloqueado" || r === "eu";
    b.title = r === "enviado" ? "Toque para cancelar o pedido" : "";
  };
  b.addEventListener("click", async () => {
    const r = pessoa.relacao;
    b.disabled = true;
    try {
      if (r === "nenhuma" || r === "recebido") {
        const { data, error } = r === "recebido"
          ? await sb.rpc("companheiro_responder", { p_de: pessoa.id, p_aceitar: true }).then((x) => ({ ...x, data: x.error ? null : "companheiro" }))
          : await sb.rpc("companheiro_pedir", { p_para: pessoa.id });
        if (error) throw error;
        pessoa.relacao = data ?? "enviado";
        toast(pessoa.relacao === "companheiro" ? `Agora vocês são companheiros de caminho.` : `Pedido enviado para ${pessoa.nome}.`);
      } else if (r === "enviado") {
        const { error } = await sb.rpc("companheiro_desfazer", { p_outro: pessoa.id });
        if (error) throw error;
        pessoa.relacao = "nenhuma";
        toast("Pedido cancelado.");
      } else if (r === "companheiro") {
        location.href = `conversa.html#com-${pessoa.id}`;
        return;
      }
      onMuda(pessoa.relacao);
    } catch (err) {
      toast(authMessage(err), "erro");
    } finally {
      desenhar();
    }
  });
  desenhar();
  return b;
}

// ---------- Cartão rápido (popover) ----------

let aberto = null;
function fecharCartao() {
  aberto?.remove();
  aberto = null;
  document.removeEventListener("keydown", escFecha);
  document.removeEventListener("click", foraFecha, true);
}
const escFecha = (e) => { if (e.key === "Escape") fecharCartao(); };
const foraFecha = (e) => { if (aberto && !aberto.contains(e.target)) fecharCartao(); };

/** Abre o cartão de uma pessoa junto do elemento clicado: foto, grau, Ver perfil, Adicionar, Mensagem. */
export async function abrirCartaoPessoa(id, ancora) {
  fecharCartao();
  const caixa = el("div", { class: "cartao-pessoa", role: "dialog", "aria-label": "Perfil" }, el("p", { class: "ajuda" }, "Carregando…"));
  document.body.append(caixa);
  aberto = caixa;
  const r = ancora.getBoundingClientRect();
  const larg = Math.min(300, innerWidth - 32);
  caixa.style.width = `${larg}px`;
  caixa.style.left = `${Math.max(16, Math.min(r.left + scrollX, scrollX + innerWidth - larg - 16))}px`;
  caixa.style.top = `${r.bottom + scrollY + 8}px`;
  setTimeout(() => { document.addEventListener("keydown", escFecha); document.addEventListener("click", foraFecha, true); });
  const { data: p, error } = await sb.rpc("perfil_de", { p_id: id });
  if (aberto !== caixa) return;
  if (error || !p) return caixa.replaceChildren(el("p", { class: "ajuda" }, authMessage(error ?? "Perfil não encontrado.")));
  const acoes = el("div", { class: "cartao-pessoa-acoes" },
    el("a", { class: "btn btn-linha btn-pequeno", href: pessoaHref(p.id) }, "Ver perfil"),
    p.relacao !== "eu" && botaoCompanhia(p, () => {}));
  caixa.replaceChildren(...filhos(
    el("div", { class: "cartao-pessoa-topo" }, avatar({ name: p.nome, avatar_path: p.avatar_path }, "m"),
      el("div", {}, el("p", { class: "cartao-pessoa-nome" }, p.nome),
        el("p", { class: "ajuda" }, [gradeLabel(p.grau), p.equipe && "Equipe", p.em_comum ? `${p.em_comum} em comum` : null].filter(Boolean).join(" · ")))),
    p.bio && el("p", { class: "secundario cartao-pessoa-bio" }, p.bio),
    acoes));
  acoes.querySelector("a")?.focus();
}

// ---------- Compartilhar: escolher para onde vai ----------

/**
 * Diálogo para mandar um anexo ({tipo, ref, titulo}) na sala do grau, na dupla ou para um companheiro,
 * com uma frase opcional. Usado pelo tarô e pelo mural.
 */
export async function dialogoCompartilhar(anexo, { me } = {}) {
  const dlg = el("dialog", { class: "dialogo-compartilhar", "aria-label": "Compartilhar" });
  const texto = el("textarea", { rows: "2", maxlength: "2000", placeholder: "Escreva algo (opcional)", "aria-label": "Mensagem" });
  const lista = el("ul", { class: "compartilhar-destinos" }, el("li", { class: "ajuda" }, "Carregando…"));
  dlg.append(
    el("div", { class: "compartilhar-topo" }, el("p", { class: "rotulo" }, "Enviar na conversa"),
      el("button", { type: "button", class: "link", onclick: () => dlg.close() }, "Fechar")),
    el("p", { class: "compartilhar-alvo" }, icon("abrir", "16"), el("strong", {}, anexo.titulo)),
    texto, lista);
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal();
  const [rel, comp] = await Promise.all([sb.rpc("my_relationships"), sb.rpc("companheiros_lista")]);
  const enviar = async (destino, botao) => {
    botao.disabled = true;
    const p_anexo = { tipo: anexo.tipo, ref: String(anexo.ref) };
    const corpo = texto.value.trim();
    const { error } = destino.com
      ? await sb.rpc("enviar_particular", { p_com: destino.com, p_corpo: corpo, p_anexo })
      : await sb.rpc("enviar_mensagem", { p_corpo: corpo, p_anexo, ...(destino.dupla ? { p_dupla: destino.dupla } : {}) });
    if (error) { botao.disabled = false; return toast(authMessage(error), "erro"); }
    toast(`Enviado para ${destino.nome}.`);
    dlg.close();
  };
  const opcao = (destino, visual) => {
    const b = el("button", { type: "button", class: "compartilhar-opcao", onclick: (e) => enviar(destino, e.currentTarget) }, visual, el("span", {}, destino.nome));
    return el("li", {}, b);
  };
  const dupla = rel.data?.dupla;
  lista.replaceChildren(...filhos(
    opcao({ nome: `Sala do ${me ? gradeLabel(me.grade_level) : "grau"}` }, icon("grupo", "20")),
    dupla && opcao({ nome: "Dupla", dupla: dupla.group_id }, icon("conversar", "20")),
    ...(comp.data?.companheiros ?? []).map((c) => opcao({ nome: c.nome, com: c.id }, avatar(c, "s")))));
  texto.focus();
}

// ---------- Atividade (avisos) ----------

const ICONE_AVISO = { curtida: "oitava", comentario: "conversar", pedido: "pessoa", aceito: "check", mensagem: "conversar" };

/** Painel com a atividade recente; marca tudo como lido ao abrir. Pedidos podem ser respondidos ali. */
export async function painelAtividade(onMuda = () => {}) {
  const box = el("div", { class: "atividade" }, el("p", { class: "ajuda" }, "Carregando…"));
  const { data, error } = await sb.rpc("meus_avisos");
  if (error) { box.replaceChildren(el("p", { class: "erro" }, authMessage(error))); return box; }
  const itens = data ?? [];
  if (!itens.length) {
    box.replaceChildren(el("p", { class: "ajuda" }, "Nada por aqui ainda. Curtidas, comentários e pedidos de companhia aparecem nesta lista."));
  } else {
    box.replaceChildren(el("ul", { class: "atividade-lista" }, itens.map((a) => {
      const li = el("li", { class: `atividade-item${a.lido ? "" : " nova"}` },
        a.de ? avatar({ name: a.de.nome, avatar_path: a.de.avatar_path }, "s") : icon(ICONE_AVISO[a.tipo] ?? "abrir", "20"),
        el("div", {}, el("a", { href: a.url.replace(/^\//, ""), class: "atividade-texto" }, a.texto),
          el("p", { class: "ajuda" }, quando(a.criado_em))));
      if (a.tipo === "pedido" && a.pendente && a.de) {
        const responder = async (aceitar, botao) => {
          botao.disabled = true;
          const { error: e } = await sb.rpc("companheiro_responder", { p_de: a.de.id, p_aceitar: aceitar });
          if (e) { botao.disabled = false; return toast(authMessage(e), "erro"); }
          li.querySelector(".atividade-acoes")?.replaceChildren(el("span", { class: "ajuda" }, aceitar ? "Aceito." : "Recusado."));
          onMuda();
        };
        li.append(el("div", { class: "atividade-acoes" },
          el("button", { type: "button", class: "btn btn-pequeno", onclick: (e) => responder(true, e.currentTarget) }, "Aceitar"),
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => responder(false, e.currentTarget) }, "Recusar")));
      }
      return li;
    })));
  }
  sb.rpc("avisos_lidos").then(() => onMuda());
  return box;
}

/** Ícone de coração (curtir), desenhado aqui para não mexer no sprite. */
export function coracao(cheio = false) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", `icon coracao${cheio ? " cheio" : ""}`);
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", "M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z");
  svg.append(p);
  return svg;
}
