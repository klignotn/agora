// @ts-check
// Portal, capítulo "Caminho até o selo": a escada dos graus, o caminho do grau lua a lua e o que
// falta para o selo. O estado (me, reqs...) vem de portal-estado.js.
import { assinarHref, el, gradeLabel, icon, praticaLiberada, ROMAN } from "./sb.js";
import { dateParts, longDate } from "./agenda.js";
import { GRAUS } from "./ui.js";
import { futureMeetings, justCompleted, me, reqs, subAtual } from "./portal-estado.js";

/** No "Caminho até o selo": a escada dos graus, o sentido do subgrau e se o sigilo está ativo. */
export function renderEscadaSecao(sub) {
  return el("section", { class: "escada-secao", "aria-label": "A escada dos graus" },
    sub?.meaning && el("p", { class: "secundario" }, `Subgrau ${me.grade_level}.${sub.position}, ${sub.name}: ${sub.meaning.toLowerCase()}.`),
    renderEscada(),
    el("p", {}, el("span", { class: `tag ${praticaLiberada(me) ? "tag-ouro" : ""} tag-sigilo` }, praticaLiberada(me) ? "Sigilo ativo" : "Sigilo desativado")));
}

/** A escada inteira, de 0 à Oitava: os graus já feitos, o atual e os de cima, trancados. */
function renderEscada() {
  const nivel = me.grade_level;
  // A explicação dos graus fechados vem uma vez, no rótulo da lista, e não repetida em cada grau.
  return el("ol", { class: "escada", "aria-label": `A escada dos graus. Você está no ${nivel === 8 ? "grau da Oitava" : gradeLabel(nivel)}; os graus de cima abrem quando você chegar.` },
    GRAUS.map((g, l) => {
      const estado = l < nivel ? "feito" : l === nivel ? "atual" : "trancado";
      const nome = l === 8 ? "Oitava" : `${gradeLabel(l)}, ${g.nome}`;
      const desc = estado === "feito" ? `${nome}, concluído` : estado === "atual" ? `${nome}, você está aqui` : nome;
      return el("li", { class: `escada-${estado}`, title: estado === "trancado" ? `${nome}, ainda fechado` : desc },
        el("span", { class: "escada-marca", style: g.cor && estado !== "trancado" ? `--cor-grau:${g.cor}` : null },
          icon(estado === "trancado" ? "cadeado" : g.icone, "16")),
        el("span", { class: "escada-rotulo", "aria-hidden": "true" }, l === 8 ? "✶" : l === 0 ? "0" : ROMAN[l]),
        el("span", { class: "sr-only" }, desc));
    }));
}

/** Extrai "x de y" do detalhe de um requisito, para a barra de progresso. */
function fracao(detail) {
  const m = /(\d+)\s+de\s+(\d+)/.exec(detail ?? "");
  return m ? { feito: Number(m[1]), total: Number(m[2]) } : null;
}

/**
 * O caminho até o próximo selo, numa linha: as 4 luas do grau (com a data de cada uma que falta)
 * e o selo no fim. No Grau 0, o caminho é a Porta de Prata que leva ao Grau I.
 */
function renderCaminho(subs) {
  const proximas = futureMeetings();
  const selo = reqs?.next_date ?? proximas.find((m) => /selo|oitava|porta/i.test(m.name))?.date ?? null;
  const proximo = reqs?.next;
  const passos = [];
  if (subs.length) {
    const cur = subAtual() ?? 1;
    for (const s of subs) {
      const estado = s.position < cur ? "feita" : s.position === cur ? "atual" : "por-vir";
      const abre = estado === "por-vir" ? proximas[s.position - cur - 1]?.date : null;
      passos.push(el("li", { class: `passo passo-${estado}${s.position === justCompleted ? " recem-feita" : ""}` },
        el("span", { class: "passo-marca" }, luaSvg(estado)),
        el("span", { class: "passo-nome" }, `${me.grade_level}.${s.position}`, el("span", { class: "passo-titulo" }, ` · ${s.name}`)),
        el("span", { class: "passo-quando" }, estado === "feita" ? "feita" : estado === "atual" ? "você está aqui" : abre ? `abre em ${dateParts(abre).curta}` : "numa próxima lua")));
    }
  } else if (me.grade_level === 0) {
    passos.push(el("li", { class: "passo passo-atual" },
      el("span", { class: "passo-marca" }, luaSvg("atual")),
      el("span", { class: "passo-nome" }, "Grau 0", el("span", { class: "passo-titulo" }, " · Ágora aberta")),
      el("span", { class: "passo-quando" }, "você está aqui")));
  }
  if (proximo || selo) {
    const nome = proximo ? (proximo.level === 8 ? proximo.name : `${gradeLabel(proximo.level)} · ${proximo.name}`) : "Próximo grau";
    passos.push(el("li", { class: `passo passo-selo${reqs?.ready ? " passo-pronto" : ""}` },
      el("span", { class: "passo-marca" }, icon(proximo ? GRAUS[proximo.level].icone : "oitava", "16")),
      el("span", { class: "passo-nome" }, me.grade_level === 0 ? "Porta de Prata" : "Selo", el("span", { class: "passo-titulo" }, ` → ${nome}`)),
      el("span", { class: "passo-quando" }, selo ? `${dateParts(selo).curta} · 21h` : "data a definir")));
  }
  if (!passos.length) return null;
  return el("ol", { class: "caminho", "aria-label": "Caminho até o próximo selo" }, passos);
}

/** O que falta para o selo: cada requisito com barra de progresso e um atalho para fazer. */
function renderMetas() {
  const itens = reqs?.items ?? [];
  if (!itens.length) return null;
  const feitos = itens.filter((i) => i.done).length;
  const atalho = {
    leituras: { href: "#estudo", label: "Ver as leituras" },
    monografia: { href: "#monografia", label: "Abrir a monografia" },
    reunioes: { href: "#reunioes", label: "Ver a reunião" },
    assinatura: { href: assinarHref(me), label: "Assinar" },
  };
  return el("div", { class: "metas" },
    el("p", { class: "metas-resumo" },
      el("strong", {}, `${feitos} de ${itens.length}`), " requisitos cumpridos",
      el("span", { class: "secundario" }, reqs.ready ? " · tudo pronto: você sobe na data do selo." : " · a subida é automática na data do selo.")),
    el("ul", { class: "metas-lista" }, itens.map((i) => {
      const f = fracao(i.detail);
      const pct = i.done ? 100 : f ? Math.round((Math.min(f.feito, f.total) / Math.max(1, f.total)) * 100) : 0;
      const ir = !i.done && atalho[i.key];
      return el("li", { class: `meta${i.done ? " meta-feita" : ""}` },
        el("span", { class: "meta-marca", "aria-hidden": "true" }, i.done ? icon("check", "16") : null),
        el("div", { class: "meta-corpo" },
          el("p", { class: "meta-nome" }, i.label, el("span", { class: "sr-only" }, i.done ? " (cumprido)" : " (pendente)")),
          el("div", { class: "meta-barra", role: "progressbar", "aria-label": i.label, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) },
            el("span", { style: `width:${pct}%` })),
          el("p", { class: "meta-det" }, i.detail, ir && el("a", { class: "link link-ouro", href: ir.href }, ir.label, icon("seta", "16")))));
    })));
}

/** Grau 0: o que a Porta de Prata abre (a vela, a meditação, o padrinho...), para nada sumir sem explicação. */
function renderAbreNoGrauI() {
  const itens = [
    !praticaLiberada(me) && ["lua", "Sigilo ativo e a vela", "Você escolhe um horário fixo; a vela mostra a sua constância nos últimos 14 dias."],
    !praticaLiberada(me) && ["praticar", "Meditação com o sigilo", "De 5 a 20 minutos por dia, com sino e registro no diário."],
    ["grupo", "Um padrinho", "Três encontros para acompanhar os primeiros passos."],
    ["escrever", "Diário de sonhos e de meditação", "Com incubação, os tipos de Macróbio e a leitura opcional pela IA."],
    ["ler", "Cadernos, leituras e a monografia", "O estudo do céu da Lua, liberado lua a lua."],
  ].filter(Boolean);
  const porta = futureMeetings().find((m) => /porta/i.test(m.name));
  return el("div", { class: "abre-grau" },
    el("p", { class: "rotulo" }, "O que abre no Grau I"),
    el("p", { class: "secundario" }, porta
      ? `A entrada é na Porta de Prata de ${longDate(porta.date)}, às 21h (lua cheia).`
      : "A entrada é numa Porta de Prata (lua cheia), às 21h."),
    el("ul", { class: "abre-lista" }, itens.map(([ic, t, d]) => el("li", {},
      el("span", { class: "abre-icone" }, icon(ic, "24")),
      el("span", {}, el("strong", {}, t), el("span", { class: "secundario" }, d))))),
    el("a", { class: "link link-ouro", href: "index.html#primeiro-selo-video" }, "Veja como foi o Primeiro Selo", icon("seta", "16")));
}

/** A trilha inteira, logo abaixo do topo. */
export function renderTrilha(subs) {
  const caminho = renderCaminho(subs);
  const resto = me.grade_level === 0 ? renderAbreNoGrauI() : renderMetas();
  if (!caminho && !resto) return null;
  return el("section", { class: "trilha", id: "requisitos", "aria-labelledby": "t-trilha" },
    el("h3", { id: "t-trilha", class: "rotulo" }, me.grade_level === 0 ? "Seu caminho até o Grau I" : "Sua trilha até o selo"),
    caminho, resto);
}

/** Desenho de uma lua: cheia (feita), crescente dourada (atual) ou contorno (por vir). */
export function luaSvg(estado) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = estado === "feita"
    ? '<circle cx="12" cy="12" r="9" fill="currentColor"/>'
    : estado === "atual"
      ? '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M12 3a9 9 0 0 1 0 18a6 9 0 0 0 0-18z" fill="currentColor"/>'
      : '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.25" stroke-dasharray="2 2.5"/>';
  return svg;
}
