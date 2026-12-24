// @ts-check
// Primeiros passos: a apresentação da primeira visita e sete passos, um por dia, que mostram o portal
// aos poucos. Cada passo leva a uma parte, e a parte se explica na primeira vez que é aberta.
// Nada fica trancado: quem quiser vai à frente, pula ou encerra.
// O andamento fica neste aparelho e em user_metadata.jornada (segue a conta, sem tabela nova).
import { el, praticaLiberada, sb, todayBR } from "./sb.js";
import { icon, MOCK } from "./ui.js";
import { fecharAoTocarFora, marcarTermos } from "./termos.js";

const DIAS_NOVO = 14; // começa sozinha só em contas criadas há até 14 dias
const DIAS_FIM = 45; // depois disso, some sem cobrar

/** @typedef {{ titulo: string, texto: string[] }} Pagina */
/** @typedef {{ id: string, titulo: string, resumo: string, acao: string, href?: string, paginas: Pagina[], precisaPratica?: boolean }} Passo */

/** @type {Passo[]} */
const PASSOS = [
  {
    id: "oficio", titulo: "Faça o seu primeiro ofício", precisaPratica: true,
    resumo: "Uma leitura, uma prática e uma linha no diário. Leva uns 15 minutos, e pode ser aos pedaços ao longo do dia.",
    acao: "Ir ao ofício de hoje", href: "#oficio",
    paginas: [{ titulo: "O ofício de hoje", texto: [
      "O ofício diário é o coração da Ágora. A leitura do dia é a mesma para todos e só fica aberta até as 23h59.",
      "A prática vem com os passos e o tempo de cada um. Na linha do diário, uma frase basta.",
      "Não fez tudo? Volte amanhã, na mesma hora."] }],
  },
  {
    id: "diario", titulo: "Conheça o seu diário",
    resumo: "O lugar do que você leu, sonhou e percebeu. Ele é privado.",
    acao: "Abrir o diário", href: "perfil.html#diario",
    paginas: [{ titulo: "O seu diário", texto: [
      "Escreva quando quiser, nas abas do grau, das leituras, dos sonhos e da meditação.",
      "Sonho se anota ao acordar, antes que fuja. Uma imagem solta já serve.",
      "O diário é privado e ninguém o avalia. No fim do grau, ele vira a matéria da sua monografia."] }],
  },
  {
    id: "escada", titulo: "Entenda a escada",
    resumo: "Grau, subgrau e selo: o que cada palavra quer dizer.",
    acao: "Ver a escada",
    paginas: [
      { titulo: "Graus e subgraus", texto: [
        "Cada grau é um céu, da Lua a Saturno. O Grau I, o da Lua, se atravessa em quatro luas cheias.",
        "Cada lua é um subgrau: limpar, receber, ver e firmar. Em grego: Katharmós, Parádosis, Epopteía e Stemmátōn epíthesis."] },
      { titulo: "A porta e o selo", texto: [
        "Quem está no Grau 0 entra no Grau I pela Porta de Prata, o rito da Lua cheia, às 21h. Quem atravessa é chamado de Mystes.",
        "De um grau ao seguinte, a passagem é o selo. Ele se abre com o tempo, a prática e a palavra, e não se compra."] },
    ],
  },
  {
    id: "vela", titulo: "Escolha a sua hora", precisaPratica: true,
    resumo: "Voltar na mesma hora todo dia é a primeira lição da Lua.",
    acao: "Ver o meu perfil", href: "perfil.html",
    paginas: [{ titulo: "O seu perfil e a sua hora", texto: [
      "Aqui ficam o seu cartão, a vela e o céu do grau. Cada dia de ofício completo acende uma das 28 mansões da Lua.",
      "Em Conta, Dados pessoais, você escolhe o horário fixo da prática.",
      "A vela derrete quando você se ausenta e se refaz quando você volta."] }],
  },
  {
    id: "conversa", titulo: "Encontre as outras pessoas",
    resumo: "O mural, a sala do seu grau e a reunião de toda quinta, às 21h.",
    acao: "Abrir a conversa", href: "conversa.html",
    paginas: [{ titulo: "A conversa", texto: [
      "No mural fala toda a Ágora. Na sala do grau, quem está no mesmo céu que você. Dá para só ler no começo.",
      "Toda quinta, às 21h, a Ágora se reúne no Discord para conversar sobre uma leitura. A pauta fica no Início.",
      "Ninguém deve obediência a ninguém, e você pode perguntar tudo.",
      "Só um silêncio é pedido: o que alguém conta da própria experiência não sai daqui sem permissão."] }],
  },
  {
    id: "manual", titulo: "Abra o manual do Grau I",
    resumo: "O Grimório dos Sete Selos, Livro I: o livro da Lua. As 16 primeiras páginas são abertas a todos.",
    acao: "Abrir o manual", href: "manual.html",
    paginas: [{ titulo: "O manual do Grau I", texto: [
      "Este livro é o mapa do céu da Lua: o mito, a prática de cada lua, os ritos e os sonhos.",
      "Leia no ritmo das luas, uma de cada vez. Ler tudo de uma vez é como ler um mapa sem andar a estrada.",
      "Comece pelas sete leis da casa, na página 9."] }],
  },
  {
    id: "magia", titulo: "Veja a Magia na Prática",
    resumo: "As horas planetárias de hoje são abertas a todos. Boa parte do resto é para assinantes.",
    acao: "Conhecer a Magia", href: "magia.html",
    paginas: [{ titulo: "Magia na Prática", texto: [
      "As horas planetárias dizem que planeta rege cada parte do dia. Escolha a sua cidade e veja a hora de agora.",
      "Quem assina encontra aqui também o ritual do mês, as oficinas, a leitura dos sonhos e a biblioteca."] }],
  },
];

// ---------- Andamento ----------

/** @typedef {{ inicio?: string, feitos: string[], ultimo?: string, apresentada?: boolean, encerrada?: boolean }} Andamento */

/** @type {Andamento} */
let andamento = { feitos: [] };
let eu = null;
let adiantado = false; // "Ver agora": vale só para esta visita
const chave = () => `agora:jornada:${eu.id}`;
const diasDesde = (d) => (Date.now() - Date.parse(d)) / 864e5;

/** Junta o que está na conta com o que está neste aparelho: um passo feito em qualquer um vale. */
async function carregar(me) {
  if (eu?.id === me.id) return;
  let local = null;
  try { local = JSON.parse(localStorage.getItem(`agora:jornada:${me.id}`) || "null"); } catch { /* sem armazenamento */ }
  const { data } = await sb.auth.getSession();
  const conta = data?.session?.user?.user_metadata?.jornada ?? null;
  const lidos = [conta, local].filter((x) => x && typeof x === "object");
  andamento = {
    inicio: lidos.map((x) => x.inicio).filter(Boolean).sort()[0],
    ultimo: lidos.map((x) => x.ultimo).filter(Boolean).sort().at(-1),
    feitos: [...new Set(lidos.flatMap((x) => (Array.isArray(x.feitos) ? x.feitos : [])))],
    apresentada: lidos.some((x) => x.apresentada),
    encerrada: lidos.some((x) => x.encerrada),
  };
  eu = me;
}

function guardar() {
  try { localStorage.setItem(chave(), JSON.stringify(andamento)); } catch { /* sem armazenamento */ }
  // Se a rede falhar, o aparelho já guardou; a conta recebe no próximo passo.
  sb.auth.updateUser({ data: { jornada: andamento } }).then(() => {}, () => {});
}

const passosDe = (me) => PASSOS.filter((p) => !p.precisaPratica || praticaLiberada(me));

/** Só contas novas, ou quem pediu para rever; some ao terminar, ao encerrar ou depois de DIAS_FIM. */
function ativa(me) {
  if (!eu || andamento.encerrada || passosDe(me).every((p) => andamento.feitos.includes(p.id))) return false;
  if (andamento.inicio) return diasDesde(andamento.inicio) <= DIAS_FIM;
  return Boolean(me.created_at) && diasDesde(me.created_at) <= DIAS_NOVO;
}

function concluir(id) {
  if (andamento.feitos.includes(id)) return;
  andamento = { ...andamento, inicio: andamento.inicio ?? new Date().toISOString(), feitos: [...andamento.feitos, id], ultimo: todayBR() };
  adiantado = false;
  guardar();
}

// ---------- A janela (uma ou mais páginas curtas) ----------

/**
 * Abre a janela e espera a pessoa fechar.
 * @param {{ rotulo: string, paginas: Pagina[], fim?: string }} opcoes
 * @returns {Promise<void>}
 */
function abrirJanela({ rotulo, paginas, fim = "Entendi" }) {
  return new Promise((resolve) => {
    let n = 0;
    const corpo = el("div", { class: "explica-corpo" });
    const voltar = el("button", { type: "button", class: "link", onclick: () => { n--; pintar(); } }, "Voltar");
    const seguir = el("button", { type: "button", class: "btn", onclick: () => {
      if (n < paginas.length - 1) { n++; pintar(); } else dlg.close();
    } });
    const dlg = el("dialog", { class: "explica explica-jornada", "aria-labelledby": "t-explica" },
      el("div", { class: "explica-topo" },
        el("p", { class: "rotulo" }, rotulo),
        el("button", { type: "button", class: "explica-fechar", "aria-label": "Fechar", onclick: () => dlg.close() }, icon("fechar", "20"))),
      corpo,
      el("div", { class: "explica-acoes" }, voltar, seguir));
    const pintar = () => {
      const p = paginas[n];
      const titulo = el("h2", { id: "t-explica", tabindex: "-1", "data-sem-termos": true }, p.titulo);
      corpo.replaceChildren();
      if (paginas.length > 1) corpo.append(el("p", { class: "explica-conta" }, `${n + 1} de ${paginas.length}`));
      corpo.append(titulo, ...p.texto.map((t) => el("p", {}, t)));
      marcarTermos(corpo);
      voltar.hidden = n === 0;
      seguir.textContent = n < paginas.length - 1 ? "Continuar" : fim;
      titulo.focus({ preventScroll: true });
    };
    dlg.addEventListener("close", () => { dlg.remove(); resolve(); }, { once: true });
    fecharAoTocarFora(dlg);
    document.body.append(dlg);
    dlg.showModal();
    pintar();
  });
}

/** A apresentação da primeira visita. Textos a partir da abertura do Manual do Grau I (p. 8 a 10, 26 e 59). */
function apresentacao(me) {
  return abrirJanela({ rotulo: "Boas-vindas à Ágora", fim: "Começar", paginas: [
    { titulo: "Uma escada, sem pressa", texto: [
      "Os antigos imaginavam o céu em sete andares, da Lua a Saturno. Na Ágora, o estudo sobe por eles, um de cada vez.",
      me.grade_level === 0 ? "Você está no Grau 0, a porta. O próximo passo é o Grau I, o céu da Lua." : "Cada andar é um grau, e o seu aparece no alto do portal."] },
    { titulo: "Todo dia, um pouco", texto: [
      praticaLiberada(me)
        ? "O ofício diário tem três tarefas: uma leitura, uma prática e uma linha no diário. São cerca de 15 minutos."
        : "O portal traz as leituras do seu grau, e o diário é seu para escrever quando quiser.",
      "O que se pede é a disposição de voltar amanhã."] },
    { titulo: "Toda Lua cheia, um rito", texto: [
      "Às 21h de Brasília, a Porta de Prata se abre para quem chega. É nela que o sigilo da Ágora fica ativo."] },
    { titulo: "O que a casa não pede", texto: [
      "Nem fé, nem obediência, nem segredo. Entrar e sair é livre, e duvidar faz parte do caminho.",
      "Nos próximos dias, mostramos uma parte do portal por vez. Palavras sublinhadas com pontos, como lunação, se explicam ao toque."] },
  ] });
}

// ---------- Para as páginas ----------

/**
 * Na primeira vez que alguém novo abre uma parte do portal, ela se apresenta. Quem chega antes da hora
 * também vê: o passo conta como feito.
 * @param {string} id id do passo
 */
export async function apresentarParte(id, me) {
  try {
    await carregar(me);
    const passo = PASSOS.find((p) => p.id === id);
    if (!passo || !ativa(me) || andamento.feitos.includes(id) || document.querySelector("dialog[open]")) return;
    concluir(id);
    await abrirJanela({ rotulo: "Primeira vez aqui", paginas: passo.paginas });
  } catch (err) { console.error("primeiros passos:", err); } // nunca atrapalha a página
}

/** No portal, depois de carregar o perfil e antes de desenhar. */
export async function prepararJornada(me) {
  try { await carregar(me); } catch (err) { console.error("primeiros passos:", err); }
}

/** Abre a apresentação uma vez, para contas novas. Quem veio por um link direto vê na próxima visita. */
export async function apresentarPortal(me, redesenhar) {
  if (!ativa(me) || andamento.apresentada || location.hash) return;
  andamento = { ...andamento, apresentada: true, inicio: andamento.inicio ?? new Date().toISOString() };
  guardar();
  await apresentacao(me);
  redesenhar();
}

/** Começa ou recomeça os primeiros passos (em "Como funciona"), para qualquer pessoa. */
export function botaoRever(me, redesenhar) {
  return el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
    if (!eu) return;
    andamento = { inicio: new Date().toISOString(), feitos: [], apresentada: true };
    adiantado = false;
    guardar();
    await apresentacao(me);
    redesenhar();
    document.getElementById("primeiros-passos")?.scrollIntoView({ block: "center" });
  } }, "Ver a apresentação e os primeiros passos");
}

/**
 * O cartão "Primeiros passos" no Início: o passo de hoje e, recolhida, a lista inteira.
 * @param {any} me
 * @param {{ oficio?: any, redesenhar: () => void }} opcoes
 * @returns {HTMLElement | null}
 */
export function renderJornada(me, { oficio, redesenhar }) {
  if (!ativa(me)) return null;
  // O primeiro ofício conta sozinho quando a pessoa faz uma das tarefas do dia.
  if (oficio && (oficio.completed_at || oficio.journal_done || oficio.practice_done || oficio.reading_done)) concluir("oficio");
  if (!ativa(me)) return null;
  const passos = passosDe(me);
  const feito = (p) => andamento.feitos.includes(p.id);
  const atual = /** @type {Passo} */ (passos.find((p) => !feito(p)));
  const feitos = passos.filter(feito).length;
  // Um passo por dia: depois de um feito hoje, o seguinte espera até amanhã (ou até "Ver agora").
  const espera = feitos > 0 && andamento.ultimo === todayBR() && !adiantado;

  const ver = (p) => abrirJanela({ rotulo: "Primeiros passos", paginas: p.paginas });
  const acao = atual.href
    ? el("a", { class: "btn btn-pequeno", href: atual.id === "oficio" && !oficio ? "#t-hoje" : comMock(atual.href) }, atual.acao)
    : el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => { await ver(atual); concluir(atual.id); redesenhar(); } }, atual.acao);

  return el("section", { class: "jornada", id: "primeiros-passos", "aria-labelledby": "t-jornada", "data-sem-termos": true },
    el("div", { class: "jornada-topo" },
      el("p", { class: "rotulo" }, "Primeiros passos"),
      el("ol", { class: "jornada-luas", role: "img", "aria-label": `${feitos} de ${passos.length} passos feitos` },
        passos.map((p) => el("li", { class: feito(p) ? "feita" : p === atual ? "atual" : "" })))),
    espera
      ? [el("h2", { id: "t-jornada" }, "Por hoje está bom"),
        el("p", { class: "secundario" }, `O passo de amanhã: ${atual.titulo[0].toLowerCase()}${atual.titulo.slice(1)}.`),
        el("div", { class: "jornada-acoes" },
          el("button", { type: "button", class: "link link-ouro", onclick: () => { adiantado = true; redesenhar(); } }, "Ver agora"))]
      : [el("h2", { id: "t-jornada" }, atual.titulo),
        el("p", { class: "secundario" }, atual.resumo),
        el("div", { class: "jornada-acoes" }, acao,
          el("button", { type: "button", class: "link", onclick: () => { concluir(atual.id); adiantado = true; redesenhar(); } }, "Pular este passo"))],
    el("details", { class: "jornada-todos" },
      el("summary", {}, "Todos os passos"),
      el("ol", {}, passos.map((p) => el("li", {},
        el("button", { type: "button", class: "link", onclick: () => ver(p) }, p.titulo),
        feito(p) && el("span", { class: "jornada-feito" }, icon("check", "16"), el("span", { class: "sr-only" }, "feito"))))),
      el("button", { type: "button", class: "link", onclick: () => { andamento = { ...andamento, encerrada: true }; guardar(); redesenhar(); } }, "Encerrar os primeiros passos")));
}

/** No modo de exemplo, os links levam os parâmetros junto. */
function comMock(href) {
  if (!MOCK || href.startsWith("#")) return href;
  const [pagina, hash] = href.split("#");
  return `${pagina}${location.search}${hash ? `#${hash}` : ""}`;
}
