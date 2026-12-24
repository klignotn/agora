// @ts-check
// Palavras da casa explicadas ao toque (Mystes, Parádosis, selo, subgrau, ofício, lunação...).
// marcarTermos() sublinha com pontos a primeira vez que cada palavra aparece num bloco; tocar abre
// uma explicação curta, com a fonte e o link do glossário.
// Os textos resumem o Manual do Grau I (Grimório dos Sete Selos, Livro I) e o livreto "Cynthia, um mês
// depois"; o que os manuais não definem (reunião de quinta, padrinho, monografia) segue o glossário do site.
// Mudou a definição aqui? Mude também em glossario.html.
import { el, icon } from "./ui.js";

const MANUAL = "Manual do Grau I";
const CYNTHIA = "Cynthia, um mês depois";
const SITE = "Glossário da Ágora";

/**
 * A chave também é a âncora em glossario.html.
 * @type {Record<string, { nome: string, sentido?: string, texto: string[], fonte: string }>}
 */
export const TERMOS = {
  mystes: {
    nome: "Mystes", sentido: "o de olhos fechados",
    texto: ["Nos mistérios de Elêusis, na Grécia antiga, era o nome de quem passava pelos ritos pela primeira vez. Vem de um verbo que quer dizer fechar: os olhos e os lábios.",
      "Na Ágora, é quem atravessou a Porta de Prata e está no Grau I. Os olhos fechados não são cegueira: é quem ainda aprende a ver no escuro. Pode perguntar tudo, e não precisa entender tudo para começar."],
    fonte: `${MANUAL}, p. 41`,
  },
  grau: {
    nome: "Grau", sentido: "um degrau da escada",
    texto: ["Os antigos imaginavam o céu em sete andares, da Lua a Saturno, com a Oitava acima deles. Cada grau da Ágora é um desses céus, e o primeiro é o da Lua.",
      "Antes da escada fica o Grau 0, a porta, aberta a qualquer pessoa."],
    fonte: `${MANUAL}, p. 8 e 222`,
  },
  subgrau: {
    nome: "Subgrau", sentido: "uma lua dentro do grau",
    texto: ["Cada grau tem quatro partes, e cada uma vai de uma Lua cheia à outra. No Grau I são Katharmós, Parádosis, Epopteía e Coroação.",
      "“Subgrau 1.2” quer dizer: Grau I, segunda lua. Se o mês foi difícil, dá para ficar mais uma lua na mesma parte. Repetir não é voltar atrás."],
    fonte: `${MANUAL}, p. 25, 44 e 224`,
  },
  katharmos: {
    nome: "Katharmós", sentido: "a purificação",
    texto: ["A primeira lua do grau: limpar o altar, a casa e o corpo, e firmar o horário da prática.",
      "A pergunta do diário é: o que eu deixo na porta?"],
    fonte: `${MANUAL}, p. 25 e 45`,
  },
  paradosis: {
    nome: "Parádosis", sentido: "a transmissão",
    texto: ["Em grego, é passar uma coisa de mão em mão: uma herança, um ofício, um rito.",
      "É a segunda lua do grau, a de receber. Aqui se recebe a chave e se aprende a abrir e fechar o próprio círculo."],
    fonte: `${MANUAL}, p. 25 e 69`,
  },
  epopteia: {
    nome: "Epopteía", sentido: "a visão",
    texto: ["Nos mistérios antigos, era o grau de quem voltava, um ano depois, para ver.",
      "É a terceira lua do grau, a do olhar: a Lua na janela, o sigilo e os sonhos."],
    fonte: `${MANUAL}, p. 25 e 89`,
  },
  coroacao: {
    nome: "Stemmátōn epíthesis", sentido: "a coroação",
    texto: ["Em grego, a imposição das coroas. É a quarta lua, a que fecha o grau.",
      "A coroa não é um prêmio. É o sinal de que o que era aprendizado virou firmeza e já pode ser passado adiante."],
    fonte: `${MANUAL}, p. 108`,
  },
  etapa: {
    nome: "Etapa", sentido: "um passo da prática",
    texto: ["A prática do Grau I tem oito etapas, duas por lua. Cada uma diz os passos, o tempo e a pergunta do diário.",
      "A seguinte só abre depois de sete sessões feitas."],
    fonte: `${MANUAL}, p. 44 e 221`,
  },
  selo: {
    nome: "Selo", sentido: "a passagem de um grau ao outro",
    texto: ["No mundo antigo, o selo era a marca na cera que fechava uma carta, e só quem tinha o direito podia romper.",
      "Na Ágora, um selo fecha cada porta da escada. Ele se abre com a palavra da porta e o trabalho feito, e nunca se compra."],
    fonte: `${MANUAL}, p. 10, 24 e 25`,
  },
  "porta-de-prata": {
    nome: "Porta de Prata", sentido: "o rito da Lua cheia",
    texto: ["Toda Lua cheia, às 21h de Brasília, a Ágora abre a porta para quem chega.",
      "Diante de uma vela, a pessoa diz o próprio nome e “Atravesso”. A partir dali, o sigilo está ativo. Quem já atravessou renova a travessia."],
    fonte: `${MANUAL}, p. 26 e 59`,
  },
  oficio: {
    nome: "Ofício", sentido: "a prática de cada dia",
    texto: ["São três tarefas, em cerca de 15 minutos: a leitura do dia, a prática da etapa e uma linha no diário.",
      "A leitura é a mesma para toda a Ágora e só fica aberta naquele dia. O que conta é voltar amanhã, na mesma hora."],
    fonte: `${SITE}; ${MANUAL}, p. 8`,
  },
  lunacao: {
    nome: "Lunação", sentido: "uma volta inteira da Lua",
    texto: ["O ciclo das fases da Lua, de cerca de 29 dias e meio. No portal, ela é contada de uma Lua cheia à outra.",
      "Cada dia de ofício completo acende uma estrela no céu dessa lunação."],
    fonte: `${MANUAL}, p. 44 e 223`,
  },
  mansoes: {
    nome: "Mansões da Lua",
    texto: ["As 28 partes do caminho da Lua no céu, uma para cada noite do mês lunar, como Agrippa as lista.",
      "No seu perfil, cada dia de ofício completo acende uma delas."],
    fonte: SITE,
  },
  sigilo: {
    nome: "Sigilo", sentido: "pequeno selo",
    texto: ["Um sinal desenhado a partir de uma frase. O da Ágora nasceu da intenção da escola: a frase perdeu as vogais e as letras repetidas, e as doze consoantes que sobraram viraram um desenho só. Ele nunca é alterado.",
      "Antes da Porta de Prata, o sigilo está adormecido: pode ser olhado, mas ainda não responde. Na travessia, ele fica ativo."],
    fonte: `${MANUAL}, p. 25 a 27`,
  },
  egregora: {
    nome: "Egrégora", sentido: "os que vigiam",
    texto: ["A presença que nasce quando um grupo pratica junto, na mesma hora e com o mesmo propósito. A da Ágora se chama Cynthia, um dos nomes antigos da Lua.",
      "Ela não manda, não exige e não castiga. É o mito da casa: ninguém é obrigado a acreditar para continuar aqui."],
    fonte: `${CYNTHIA}, p. 3 e 4`,
  },
  themelios: {
    nome: "Themélios", sentido: "alicerce",
    texto: ["A palavra do Grau I, entoada em todas as práticas do céu da Lua. Em grego, ΘΕΜΕΛΙΟΣ."],
    fonte: `${MANUAL}, p. 45 e 224`,
  },
  oitava: {
    nome: "Oitava", sentido: "o céu das estrelas fixas",
    texto: ["A esfera acima dos sete céus, de onde, no mito da escada, a alma desce e para onde volta.",
      "É o último grau: o lugar onde uma faísca acende a outra."],
    fonte: `${MANUAL}, p. 223; ${CYNTHIA}, p. 14`,
  },
  florilegio: {
    nome: "Florilégio", sentido: "colheita de flores",
    texto: ["Na Idade Média, era um livro feito de trechos escolhidos de outros livros.",
      "Aqui, é a sua coleção: cada leitura do dia que você guarda fica no seu perfil."],
    fonte: `${MANUAL}, p. 178`,
  },
  "horas-planetarias": {
    nome: "Horas planetárias",
    texto: ["O dia e a noite divididos em doze partes cada, e cada parte regida por um planeta. Elas mudam de tamanho com as estações.",
      "Servem para escolher a hora de uma prática. O portal calcula as da sua cidade."],
    fonte: `${MANUAL}, p. 222`,
  },
  "reuniao-de-quinta": {
    nome: "Reunião de quinta",
    texto: ["Toda quinta, às 21h, no Discord: todos os graus conversam sobre uma leitura. Dá para vir sem ter lido, e só para ouvir."],
    fonte: SITE,
  },
  padrinho: {
    nome: "Padrinho ou madrinha",
    texto: ["Quem convidou você. Acompanha os seus primeiros passos em três conversas. Não manda em você nem avalia o seu trabalho."],
    fonte: SITE,
  },
  monografia: {
    nome: "Monografia",
    texto: ["O texto que você escreve no fim de cada grau, do I ao VII. É lido por pessoas que não sabem quem escreveu. Com “ainda não”, você revê e tenta de novo, sem punição."],
    fonte: SITE,
  },
};

// Da expressão mais longa para a mais curta: "monografia do grau" ganha de "grau".
const PADROES = /** @type {[RegExp, string][]} */ ([
  [/Stemm[áa]t[ōo]n ep[íi]thesis/iu, "coroacao"],
  [/horas planet[áa]rias/iu, "horas-planetarias"],
  [/mans(?:ões|ão) da Lua/iu, "mansoes"],
  [/Porta de Prata/u, "porta-de-prata"],
  [/reuni(?:ão|ões) de quinta/iu, "reuniao-de-quinta"],
  [/ofício (?:de hoje|do dia|diário|completo)/iu, "oficio"],
  [/Katharm[óo]s/iu, "katharmos"],
  [/Par[áa]dosis/iu, "paradosis"],
  [/Epopte[íi]a/iu, "epopteia"],
  [/Them[ée]lios|ΘΕΜΕΛΙΟΣ/iu, "themelios"],
  [/egr[ée]gora/iu, "egregora"],
  [/Floril[ée]gio/iu, "florilegio"],
  [/monografias?/iu, "monografia"],
  [/Mystes/u, "mystes"],
  [/subgraus?/iu, "subgrau"],
  [/luna(?:ção|ções)/iu, "lunacao"],
  [/padrinho/iu, "padrinho"],
  [/Oitava/u, "oitava"],
  [/sigilos?/iu, "sigilo"],
  [/etapas?/iu, "etapa"],
  [/selos?/iu, "selo"],
  [/Grau (?:0|VI{0,3}|IV|I{1,3})/u, "grau"],
]);
const GERAL = new RegExp(`(?<![\\p{L}\\p{N}])(?:${PADROES.map(([r]) => `(${r.source})`).join("|")})(?![\\p{L}\\p{N}])`, "giu");
// Dentro disto nada é marcado: controles, o que as pessoas escreveram e o que já explica a palavra.
const FORA = "a, button, summary, label, input, textarea, select, dialog, svg, time, .sr-only, .ranking, .como-funciona, .monografia-texto, .markdown, [contenteditable], [data-sem-termos]";

/** Botão discreto (sublinhado de pontos) que abre a explicação. */
export function termo(id, rotulo) {
  const t = TERMOS[id];
  if (!t) return document.createTextNode(rotulo ?? id);
  return el("button", { type: "button", class: "termo", "data-termo": id, "aria-haspopup": "dialog", title: "O que é isto?",
    onclick: (e) => abrirTermo(id, e.currentTarget) }, rotulo ?? t.nome);
}

/** Marca, em cada raiz, a primeira aparição de cada palavra. Pode ser chamada de novo depois de redesenhar. */
export function marcarTermos(...raizes) {
  for (const raiz of raizes.flat()) {
    if (!(raiz instanceof Element) || raiz.matches(FORA)) continue;
    // Só conta o que está dentro da raiz: uma janela pode marcar o próprio texto.
    const fora = (n) => { const x = n.parentElement?.closest(FORA); return Boolean(x && raiz.contains(x)); };
    const vistos = new Set([...raiz.querySelectorAll(".termo")].map((b) => /** @type {HTMLElement} */ (b).dataset.termo));
    const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (fora(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nos = [];
    while (andar.nextNode()) nos.push(/** @type {Text} */ (andar.currentNode));
    for (const no of nos) {
      const texto = no.data, partes = [];
      let fim = 0;
      for (const m of texto.matchAll(GERAL)) {
        const [padrao, id] = PADROES[m.slice(1).findIndex((x) => x != null)];
        // A busca geral ignora maiúsculas; nos nomes próprios (Mystes, Oitava, Grau I) elas contam.
        if (vistos.has(id) || !padrao.test(m[0])) continue;
        vistos.add(id);
        partes.push(texto.slice(fim, m.index), termo(id, m[0]));
        fim = m.index + m[0].length;
      }
      if (partes.length) no.replaceWith(...partes, texto.slice(fim));
    }
  }
}

/** Fecha ao tocar fora da caixa. */
export function fecharAoTocarFora(dlg) {
  dlg.addEventListener("click", (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
}

/** Explicação de uma palavra: folha que sobe no celular; ao lado da palavra no computador. */
export function abrirTermo(id, ancora) {
  const t = TERMOS[id];
  if (!t) return;
  const dlg = el("dialog", { class: "explica explica-termo", "aria-labelledby": "t-termo" },
    el("div", { class: "explica-topo" },
      el("h2", { id: "t-termo", tabindex: "-1" }, t.nome),
      el("button", { type: "button", class: "explica-fechar", "aria-label": "Fechar", onclick: () => dlg.close() }, icon("fechar", "20"))),
    t.sentido && el("p", { class: "explica-sentido" }, t.sentido),
    ...t.texto.map((p) => el("p", {}, p)),
    el("p", { class: "explica-fonte" }, t.fonte, " · ",
      el("a", { href: `glossario.html#${id}`, target: "_blank", rel: "noopener" }, "Ver no glossário")));
  dlg.addEventListener("close", () => dlg.remove(), { once: true });
  fecharAoTocarFora(dlg);
  document.body.append(dlg);
  dlg.showModal();
  /** @type {HTMLElement} */ (dlg.querySelector("h2")).focus({ preventScroll: true });
  if (ancora && matchMedia("(min-width: 720px)").matches) {
    const a = ancora.getBoundingClientRect(), d = dlg.getBoundingClientRect(), borda = 16;
    const abaixo = a.bottom + 8 + d.height <= innerHeight - borda;
    dlg.style.margin = "0";
    dlg.style.left = `${Math.max(borda, Math.min(a.left, innerWidth - d.width - borda))}px`;
    dlg.style.top = `${Math.max(borda, abaixo ? a.bottom + 8 : a.top - d.height - 8)}px`;
  }
}
