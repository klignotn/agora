// @ts-check
// Portal, capítulo "Monografia do grau": o que ela pede, o prazo e em que pé está a da pessoa.
import { el, formatDate, icon, milhar } from "./sb.js";
import { me, reqs, subAtual } from "./portal-estado.js";

const ESTRUTURA = [
  ["A pergunta do grau", "e a sua resposta."],
  ["Diálogo com as leituras", "pelo menos duas leituras do grau, com a referência."],
  ["A prática", "contada a partir do seu diário."],
  ["Fonte e interpretação", "o que é da fonte e o que é seu."],
];

/** Barra de prazo: do começo do grau até o fim do envio (14 dias antes do selo). */
function barraPrazo(prazo, aberta, item) {
  const inicio = new Date(me.grade_since).getTime();
  const total = Math.max(1, prazo - inicio);
  const pct = Math.min(100, Math.max(0, ((Date.now() - inicio) / total) * 100));
  const dias = Math.ceil((prazo - Date.now()) / 86400000);
  const enviada = item && /Enviada|leitura|Passa/.test(item.detail);
  const texto = enviada ? "Monografia entregue."
    : dias < 0 ? "O prazo deste selo passou; o envio reabre depois do selo."
      : `${aberta ? "Envio aberto" : "Envio fecha"} · faltam ${dias} ${dias === 1 ? "dia" : "dias"} até ${formatDate(new Date(prazo).toISOString())}`;
  return el("div", { class: `prazo${dias < 14 && !enviada ? " prazo-perto" : ""}${enviada ? " prazo-feito" : ""}` },
    el("div", { class: "prazo-trilho", role: "progressbar", "aria-label": "Tempo até o prazo da monografia",
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(enviada ? 100 : pct)) },
    el("span", { style: `width:${enviada ? 100 : pct}%` })),
    el("p", { class: "prazo-texto" }, texto));
}

export function renderMonograph(grade, subs) {
  if (!grade.requires_monograph || !grade.monograph_theme) return null;
  const item = reqs?.items?.find((i) => i.key === "monografia");
  const visao = subs.find((s) => s.position === 3);
  const selo = reqs?.next_date;
  const prazo = selo ? new Date(`${selo}T12:00:00-03:00`).getTime() - 14 * 86400000 : null;
  const prazoTxt = prazo ? formatDate(new Date(prazo).toISOString()) : null;
  const cur = subAtual() ?? 4;
  const aberta = cur >= 3;
  const tamanho = `${milhar(grade.monograph_min_words)} a ${milhar(grade.monograph_max_words)} palavras`;
  const fatos = [
    ["Tema", grade.monograph_theme],
    ["Tamanho", tamanho],
    ["Prazo", [
      aberta ? "O envio está aberto" : `Abre no subgrau ${me.grade_level}.3${visao ? ` (${visao.name})` : ""}`,
      prazoTxt ? `e vai até ${prazoTxt}, 14 dias antes do selo de ${formatDate(selo)}, quando os avaliadores são sorteados.` : "e vai até 14 dias antes do selo.",
    ].join(" ")],
  ];
  const detalhes = [
    el("dl", { class: "mono-fatos" }, fatos.map(([k, v]) => el("div", {}, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))),
    el("p", { class: "rotulo mono-estrutura-titulo" }, "Estrutura"),
    el("ol", { class: "mono-estrutura" }, ESTRUTURA.map(([t, x]) => el("li", {}, el("strong", {}, t), `: ${x}`))),
    el("div", { class: "mono-acoes" },
      el("a", { class: "btn btn-pequeno", href: "perfil.html?monografia=abrir#monografias" },
        item?.detail === "Ainda não começada" ? "Começar o rascunho" : "Abrir o rascunho"),
      item && el("span", { class: `tag${item.done ? " tag-ok" : ""}` }, item.detail)),
    el("p", { class: "ajuda" }, "Dois leitores sorteados respondem quatro perguntas: respondeu à pergunta do grau? Usou as leituras, com referência? Contou a prática com honestidade? Separou fonte de opinião? Quatro “sim” passam; qualquer “não” volta como “ainda não”, com um comentário dizendo o que falta."),
  ];
  // Antes de o envio abrir (e sem rascunho), o bloco fica recolhido: o tema e a estrutura estão a um toque.
  const recolher = !aberta && (!item || item.detail === "Ainda não começada");
  return el("section", { class: "bloco monografia-grau", id: "monografia", "aria-labelledby": "t-mono" },
    el("h3", { id: "t-mono", class: "sr-only" }, "Monografia do grau"),
    prazo && barraPrazo(prazo, aberta, item),
    recolher
      ? el("details", { class: "recolhivel" },
        el("summary", {}, `Tema, tamanho e estrutura · abre no subgrau ${me.grade_level}.3`, icon("abrir", "16")),
        ...detalhes)
      : detalhes);
}
