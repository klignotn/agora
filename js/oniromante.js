// @ts-check
// Cartão "Leitura de sonhos" (o oniromante da Ágora), usado no portal e em Magia na Prática.
// Para quem assina: atalho para registrar o sonho e quantas leituras ainda restam no mês.
// Para quem não assina: um exemplo de leitura e o convite para assinar.
// No Grau 0 (antes da prática liberada) não aparece: a análise começa no Grau I.
import { el, icon, praticaLiberada } from "./sb.js";
import { iaStatus } from "./ia.js";

const ESCONDER = "agora-oniromante-depois";

/** Exemplo fixo, marcado como exemplo, para quem ainda não assina ver como é uma leitura. */
const EXEMPLO = {
  sonho: "Eu atravessava um rio à noite numa barca pequena. Na outra margem havia uma porta acesa, mas eu não conseguia lembrar a palavra para abri-la.",
  leitura: [
    "Pela classificação de Macróbio, é um somnium: imagens veladas que pedem interpretação, não um aviso literal. O rio é o limiar clássico entre dois estados, e a barca diz que a travessia já começou.",
    "A porta acesa do outro lado combina com o céu da Lua do Grau I: a luz que guia sem ainda revelar. Esquecer a palavra não é falha, é o ponto em que o sonho pede prática, não força.",
  ],
  pergunta: "Que palavra você ainda não se permitiu dizer em voz alta?",
};

function dispensado() {
  try { return Number(localStorage.getItem(ESCONDER) ?? 0) > Date.now(); } catch { return false; }
}

/**
 * opts.assinarHref: link para a assinatura. opts.dispensavel: mostra "Agora não" (some por 7 dias) para quem não assina.
 * Devolve null quando não se aplica.
 */
export function cartaoOniromante(me, { assinarHref = "assinar.html", dispensavel = false } = {}) {
  if (!praticaLiberada(me)) return null;
  const assina = Boolean(me.subscribed || me.is_staff);
  if (!assina && dispensavel && dispensado()) return null;

  const cabeca = [
    el("p", { class: "rotulo" }, assina ? "Leitura de sonhos" : el("span", {}, icon("cadeado", "16"), " Leitura de sonhos · para assinantes")),
    el("h2", {}, "O que o seu sonho está dizendo?"),
    el("p", { class: "secundario" },
      "Escreva o sonho ao acordar. O oniromante da Ágora lê as imagens pela tradição que você estuda (os tipos de sonho de Macróbio, Artemidoro, as correspondências do seu céu) e devolve uma leitura e uma pergunta para o diário."),
  ];

  if (assina) {
    const conta = el("p", { class: "ajuda oniromante-conta" });
    iaStatus().then((s) => {
      const restam = Math.max(0, (s.limit ?? 20) - (s.used ?? 0));
      conta.textContent = `${restam} de ${s.limit ?? 20} leituras disponíveis este mês.`;
    }).catch(() => {});
    return el("section", { class: "bloco oniromante", id: "oniromante" }, ...cabeca,
      el("div", { class: "item-acoes" },
        el("a", { class: "btn", href: "perfil.html#diario-sonhos" }, icon("ler", "16"), "Registrar um sonho"),
        el("a", { class: "link", href: "perfil.html#diario-sonhos" }, "Ver meus sonhos")),
      conta);
  }

  const caixa = el("section", { class: "bloco oniromante oniromante-trancado", id: "oniromante" }, ...cabeca,
    el("figure", { class: "oniromante-exemplo" },
      el("figcaption", { class: "rotulo" }, "Exemplo de leitura"),
      el("blockquote", { class: "oniromante-sonho" }, `“${EXEMPLO.sonho}”`),
      ...EXEMPLO.leitura.map((p) => el("p", {}, p)),
      el("p", { class: "oniromante-pergunta" }, EXEMPLO.pergunta)),
    el("div", { class: "item-acoes" },
      el("a", { class: "btn", href: assinarHref }, "Assinar e ler os meus sonhos"),
      el("a", { class: "link", href: "perfil.html#diario-sonhos" }, "Escrever um sonho no diário"),
      dispensavel && el("button", { type: "button", class: "link", onclick: () => {
        try { localStorage.setItem(ESCONDER, String(Date.now() + 7 * 864e5)); } catch { /* sem armazenamento */ }
        caixa.remove();
      } }, "Agora não")),
    el("p", { class: "ajuda" }, "Até 20 leituras por mês, só você vê. É uma leitura simbólica, não orientação médica ou psicológica."));
  return caixa;
}
