// Portal do membro: onde estou, o que fazer este mês, próximo encontro e o estudo do grau.
import {
  assinarHref, authMessage, el, formatDate, gradeLabel, icon, openFile, ajustarNavegacao, praticaLiberada, requireSession, sb, setGradeAccent, textLabel, toast, todayBR,
} from "./sb.js";
import { describeMeeting, HORA, longDate } from "./agenda.js";
import { ehGrego, GRAUS, imagemGravura, MOCK, selo, sigilo, transliterar } from "./ui.js";
import { renderOficio } from "./oficio.js";
import { renderSelosEtapa } from "./perfil-oficio.js";
import { playerLeitura } from "./player.js";
import { enviarOrigemUmaVez } from "./origem.js";
import { esquecerVolta, lerVolta } from "./volta.js";
import { contagemPorta } from "./porta.js";
import { apresentarPortal, botaoRever, prepararJornada, renderJornada } from "./jornada.js";
import { marcarTermos } from "./termos.js";
import { renderAntigaDupla, renderGrupo, renderNextMeeting, renderSponsor, renderToReview, sponsorPlan } from "./portal-pessoas.js";
import { current, definirEstado, futureMeetings, me, meetings, reqs, reunioes, subAtual } from "./portal-estado.js";
import { logOpen, renderBusca, renderMonth, renderStudy, renderStudyHead } from "./portal-estudo.js";
import { renderMonograph } from "./portal-monografia.js";
import { palavras, passagem, passagemPendente, viradaDeHoje } from "./passagem.js";
import { ceu, iniciarCeu, mergulhar, mergulho, queimarLinha } from "./portal-ceu.js";
import { viverPassagem } from "./portal-passagem.js";
import { renderBannerPlanos } from "./portal-planos.js";
import { renderRanking } from "./portal-ranking.js";
import { desenrolar, iniciarRito } from "./portal-rito.js";
import { botaoInstalar, cartaoInstalar } from "./instalar.js";
import { avisarMudanca, carregarReunioes, momento, quandoReuniao, renderReuniao, reuniaoAtual } from "./reunioes.js";
import { luaSvg, renderEscadaSecao, renderTrilha } from "./portal-trilha.js";

const app = document.getElementById("app");
const session = await requireSession();
// Criou a conta para abrir uma banca e o link do e-mail a deixou aqui: segue para a banca, uma vez.
const seguir = session.user?.user_metadata?.criar_senha ? null : lerVolta();
if (seguir) { esquecerVolta(); location.replace(seguir); }
enviarOrigemUmaVez(sb).catch(() => {});
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let grupo = null;
let oficio = null; // ofício de hoje (Grau I em diante): today_office()  // link do grupo dos assinantes (só vem para quem assina)
let allMeetings = [], rel, reviews, presenca = null, meditacaoHoje = null;
let ranking = null;
let cena = null; // a passagem de grau que a pessoa ainda não viu: passagemPendente()
let perguntaSelo = null; // pergunta_selo(): a nota da noite do selo, se ainda não respondida
let pratica = { sky: null, badges: [], stage: null }; // etapas da prática do grau (selos de etapa)

// Contagem até a Porta de Prata: um nó só, reaproveitado a cada render().
const porta = contagemPorta({
  texto: "Quem está no Grau 0 atravessa a porta e tem o sigilo ativado. Quem já atravessou abre o próximo subgrau, às 22h. O link da transmissão sai no grupo, no próprio dia.",
});

// O lugar da Lua e da gravura, atrás da contagem (só desenho: js/portal-ceu.js).
porta?.append(el("span", { class: "ceu-lua", "data-ceu": "lua", "aria-hidden": "true" }));

// ---------- Utilidades ----------

function storage(fn) {
  try { return fn(window.localStorage); } catch { return null; }
}

/**
 * Compara o grau e o subgrau de agora com os da última visita. Se avançou, devolve o aviso
 * de conclusão (com animação discreta) e grava a posição nova. Em noite de encontro, espera a virada das
 * 22h; quem vê a cena da passagem (portal-passagem.js) não precisa do aviso.
 */
function renderProgressNews(grade, sub) {
  if (viradaDeHoje(todayBR(), meetings, Date.now())) return null;
  const key = `agora:visto:${me.id}`;
  const now = { level: me.grade_level, sub: sub?.position ?? 1 };
  const before = storage((s) => JSON.parse(s.getItem(key) || "null"));
  storage((s) => s.setItem(key, JSON.stringify(now)));
  if (!before) return null;
  const subiuGrau = now.level > before.level;
  const novoSub = now.level === before.level && now.sub > before.sub;
  if (!subiuGrau && !novoSub) return null;
  definirEstado({ justCompleted: novoSub ? before.sub : null });
  if (cena) return null;
  const nome = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)} · ${grade.name}`;
  const box = el("section", { class: "concluido", role: "status" },
    icon(subiuGrau ? GRADE_ICONS[me.grade_level] : "check", "24"),
    el("p", {}, subiuGrau
      ? `Você subiu para o ${nome}. As leituras e a prática do novo céu já estão aqui.`
      : `Subgrau ${before.level}.${before.sub} concluído. Começa agora o ${now.level}.${now.sub} · ${sub?.name ?? ""}.`),
    el("button", { type: "button", class: "link", "aria-label": "Fechar", onclick: () => box.remove() }, icon("fechar")));
  return box;
}

// ---------- A pergunta da noite do selo ----------

/** Uma vez por subida de grau, nos 7 dias seguintes: de 0 a 10, e por quê. Some ao responder ou dispensar. */
function renderPerguntaSelo() {
  if (!perguntaSelo) return null;
  const q = perguntaSelo;
  const porque = el("textarea", { id: "selo-porque", maxlength: "1000", rows: "3" });
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  const notas = el("div", { class: "notas" }, Array.from({ length: 11 }, (_, n) =>
    el("label", {}, el("input", { type: "radio", name: "selo-nota", value: String(n) }), el("span", {}, String(n)))));
  const enviar = async (nota) => {
    const { error } = await sb.rpc("responder_selo", { p_id: q.id, p_nota: nota, p_porque: nota == null ? null : porque.value });
    if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
    perguntaSelo = null;
    const livro = q.de >= 1 && el("a", { class: "link link-ouro", href: `livro.html?grau=${q.de}` }, `Abrir o livro do ${gradeLabel(q.de)}`);
    caixa.replaceChildren(...[el("p", { role: "status" }, nota == null ? "Tudo bem. Não perguntamos de novo." : "Obrigado. A sua resposta chegou à equipe."), livro].filter(Boolean));
  };
  const caixa = el("section", { class: "pergunta-selo", "aria-labelledby": "t-selo" },
    el("p", { class: "rotulo" }, q.grau === 1 ? "Depois da Porta de Prata" : `Depois do selo do ${gradeLabel(q.grau)}`),
    el("h2", { id: "t-selo" }, "De 0 a 10, quanto você indicaria a Ágora a alguém próximo?"),
    el("form", { onsubmit: (e) => {
      e.preventDefault();
      const marcada = notas.querySelector("input:checked");
      if (!marcada) { msg.textContent = "Escolha uma nota de 0 a 10."; msg.hidden = false; return; }
      enviar(Number(marcada.value));
    } },
      el("fieldset", {}, el("legend", { class: "sr-only" }, "Nota de 0 a 10"), notas,
        el("div", { class: "notas-extremos", "aria-hidden": "true" }, el("span", {}, "nada provável"), el("span", {}, "com certeza"))),
      el("label", { for: "selo-porque" }, "Por quê? (se quiser contar)"),
      porque,
      msg,
      el("div", { class: "acoes" },
        el("button", { type: "submit", class: "btn" }, "Enviar"),
        el("button", { type: "button", class: "link", onclick: () => enviar(null) }, "Agora não")),
      el("p", { class: "ajuda" }, "A equipe lê as notas e os porquês sem o seu nome.")));
  return caixa;
}
const GRADE_ICONS = ["oitava", "lua", "mercurio", "venus", "sol", "marte", "jupiter", "saturno", "oitava"];

// ---------- Tela ----------

function render() {
  const grade = current.grade;
  const subs = current.subgrades;
  const sub = subs.find((s) => s.position === subAtual());

  const blocos = [];
  const senha = renderSenhaAviso();
  if (senha) blocos.push(senha);
  const news = renderProgressNews(grade, sub);
  if (news) blocos.push(news);

  // A página em capítulos, em ordem de importância: o que fazer hoje, onde você está,
  // o estudo do grau, a monografia, as pessoas e, por último, como funciona.
  // "Hoje" fica sempre aberto. No celular, os outros começam fechados, com uma linha do que há dentro.
  const of = renderOficio(oficio, {
    onUpdate: (novo) => { const antes = oficio; oficio = novo; render(); acenderTarefa(antes); atualizarSelo(); document.getElementById("oficio")?.scrollIntoView({ block: "nearest" }); },
    aoGuardarLinha: queimarLinha,
  });
  if (of && oficio?.completed_at && !me.subscribed) { const convite = conviteMagia(); if (convite) of.append(convite); }
  const mono = renderMonograph(grade, subs);
  // O Início em três andares: onde você está (o grau, em destaque) → a mesa do dia (Hoje à esquerda;
  // Para ler e Esta semana ao lado) → o resto do grau, num índice de capítulos recolhidos.
  if (porta) blocos.push(porta);
  // "Instalar o app": uma faixa fina, só no celular e só para quem ainda não instalou.
  blocos.push(cartaoInstalar());
  // Primeiros passos: só para contas novas (ou para quem pediu para rever, em "Como funciona").
  blocos.push(renderJornada(me, { oficio, redesenhar: render }));
  blocos.push(renderManual());
  blocos.push(renderOnde(grade, subs, sub));
  // O Caderno da lua em que a pessoa está fica no topo, antes da mesa do dia.
  blocos.push(renderCaderno(grade, sub));
  // A reunião de quinta: no dia dela, antes da mesa; nos outros, logo depois.
  const quinta = renderReuniao({ me, dados: reunioes, redesenhar: redesenharReuniao });
  const hojeTem = quinta && quandoReuniao(/** @type {any} */ (reuniaoAtual(reunioes))) === "hoje";
  if (hojeTem) blocos.push(quinta);
  blocos.push(el("div", { class: "mesa", "data-ceu": "lado" },
    el("section", { class: "mesa-hoje", "aria-labelledby": "t-hoje" },
      el("h2", { id: "t-hoje", class: "mesa-titulo" }, "Hoje"),
      ...[of, renderPractice(grade), renderBannerPlanos(me), renderPerguntaSelo()].filter(Boolean)),
    el("aside", { class: "mesa-lado", "aria-label": "Objetivo, leituras e semana" },
      ...[renderObjetivo(grade), renderParaLer(sub), renderEstaSemana(grade)].filter(Boolean))));
  if (!hojeTem) blocos.push(quinta);

  const caps = [
    ["grau", "Caminho até o selo", resumoGrau(grade, sub), [renderEscadaSecao(sub), renderTrilha(subs), renderSelosEtapa(pratica)]],
    ["estudo", "Estudo do grau", resumoEstudo(sub), [renderBusca(), renderStudyHead(grade), renderMonth(grade, sub),
      el("div", { class: "estudo-completo" },
        el("h3", { class: "estudo-completo-titulo" }, "Cadernos e leituras, subgrau a subgrau"),
        renderStudy())]],
    ["monografia", "Monografia do grau", resumoMonografia(grade), [mono]],
    ["pessoas", "Pessoas e encontros", resumoPessoas(),
      [el("div", { class: "pessoas-grade" }, [renderSponsor({ me, rel, allMeetings }), renderNextMeeting(meetings), renderGrupo({ me, grupo }), renderToReview(reviews), renderAntigaDupla(rel)].filter(Boolean))]],
    ["como", "Como funciona", "Graus, subgraus, etapas, selos, monografia, reunião de quinta e padrinho.", [renderHowItWorks()]],
  ].filter(([, , , filhos]) => filhos.some((f) => f && !(f.classList?.contains("pessoas-grade") && !f.childElementCount)));
  blocos.push(el("h2", { class: "indice-titulo" }, "Todo o grau"));
  caps.forEach(([id, titulo, resumo, filhos]) => blocos.push(capitulo(id, titulo, resumo, filhos)));
  // Por último, o ranking dos mais constantes (sem a equipe).
  blocos.push(renderRanking(ranking, () => carregarRanking()));
  if (ceu.vivo) blocos.push(el("div", { class: "horizonte", "data-ceu": "horizonte", "aria-hidden": "true" }));
  pintarSelo();

  // Sem animação de entrada no portal: a página é redesenhada a cada ofício marcado.
  app.replaceChildren(el("h1", { class: "sr-only" }, "Portal de estudos"), ...blocos.filter(Boolean));
  marcarTermos([...app.children]);
}

/** A tarefa que acabou de ser cumprida acende (a página inteira é redesenhada; o CSS faz o resto). */
function acenderTarefa(antes) {
  ["reading_done", "practice_done", "journal_done"].forEach((k, i) => {
    if (antes?.[k] || !oficio?.[k]) return;
    const cartao = document.getElementById("oficio");
    cartao?.querySelectorAll(".oficio-tarefa")[i]?.classList.add("acendeu");
    cartao?.classList.add("respondeu");
  });
}

// ---------- Capítulos que abrem e fecham ----------

/** O que a pessoa abriu ou fechou nesta visita (sessionStorage), por capítulo. */
const CHAVE_CAPS = "agora:portal-capitulos";
const escolhasCaps = (() => { try { return JSON.parse(sessionStorage.getItem(CHAVE_CAPS) || "{}"); } catch { return {}; } })();
/** O índice do grau começa todo fechado: o Início é a mesa do dia; cada capítulo abre quando a pessoa pede (ou por um link). */
const capAberto = (id) => escolhasCaps[id] ?? false;

/**
 * Um capítulo do portal: título grande e, nos que recolhem, uma linha do que há dentro.
 * O título é um botão (aria-expanded) que mostra e esconde o corpo; "Hoje" não recolhe.
 */
function capitulo(id, titulo, resumo, filhos) {
  const corpo = filhos.filter(Boolean);
  if (id === "hoje") {
    return el("section", { class: "capitulo", id: `cap-${id}`, "aria-labelledby": `t-cap-${id}` },
      el("header", { class: "capitulo-cabeca" }, el("h2", { id: `t-cap-${id}`, class: "capitulo-titulo" }, titulo)),
      ...corpo);
  }
  const aberto = capAberto(id);
  const sec = el("section", { class: "capitulo capitulo-recolhivel", id: `cap-${id}`, "data-cap": id, "aria-labelledby": `t-cap-${id}` },
    el("header", { class: "capitulo-cabeca" },
      el("h2", { id: `t-cap-${id}`, class: "capitulo-titulo" },
        el("button", { type: "button", class: "capitulo-botao", "aria-expanded": String(aberto), "aria-controls": `cap-${id}-corpo`,
          "aria-describedby": resumo ? `cap-${id}-resumo` : null, onclick: (e) => alternarCapitulo(sec, e.currentTarget.getAttribute("aria-expanded") !== "true", true) },
        el("span", {}, titulo), icon("abrir", "24"))),
      resumo && el("p", { class: "capitulo-resumo", id: `cap-${id}-resumo` }, resumo)),
    el("div", { class: "capitulo-corpo", id: `cap-${id}-corpo`, hidden: !aberto }, ...corpo));
  return sec;
}

function alternarCapitulo(sec, abrir, animar = false) {
  desenrolar(sec.querySelector(".capitulo-corpo"), abrir, animar);
  sec.querySelector(".capitulo-botao").setAttribute("aria-expanded", String(abrir));
  escolhasCaps[sec.dataset.cap] = abrir;
  try { sessionStorage.setItem(CHAVE_CAPS, JSON.stringify(escolhasCaps)); } catch { /* sem armazenamento */ }
}

/** Abre o capítulo e os <details> em volta de um elemento (links internos, a busca e os e-mails). */
function abrirAte(alvo) {
  const sec = alvo.closest(".capitulo-recolhivel");
  if (sec && sec.querySelector(".capitulo-corpo").hidden && alvo !== sec) alternarCapitulo(sec, true);
  for (let d = alvo.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
}

// Um link interno (#estudo, #monografia, #padrinho...) abre o capítulo fechado antes de rolar até ele.
app.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || a.getAttribute("href").length < 2) return;
  let alvo = null;
  try { alvo = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))); } catch { return; }
  if (alvo) abrirAte(alvo);
});

// ---------- O que há dentro de cada capítulo, em uma linha ----------

function resumoGrau(grade, sub) {
  const itens = reqs?.items ?? [];
  const feitos = itens.filter((i) => i.done).length;
  if (me.grade_level === 0) {
    const porta = futureMeetings().find((m) => /porta/i.test(m.name));
    return porta ? `Grau 0, a porta. A entrada no Grau I é na Porta de Prata de ${longDate(porta.date)}.` : "Grau 0, a porta. A entrada no Grau I é numa Porta de Prata.";
  }
  const nome = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)}, ${grade.name}`;
  return [`${nome}.`, sub && `Subgrau ${me.grade_level}.${sub.position}, ${sub.name}.`,
    itens.length && `${feitos} de ${itens.length} requisitos para o selo.`].filter(Boolean).join(" ");
}

function resumoEstudo(sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const centrais = current.readings.filter((r) => inSub(r) && r.layer === "central");
  const central = centrais.find((r) => !r.read) ?? centrais[0];
  if (central) return `Leitura central do mês: ${[central.author, central.title].filter(Boolean).join(", ")}.`;
  const texto = current.texts.find((t) => inSub(t));
  return texto ? `${textLabel(texto)}.` : "Cadernos, leituras e aulas do grau.";
}

function resumoMonografia(grade) {
  if (!grade.requires_monograph || !grade.monograph_theme) return null;
  const item = reqs?.items?.find((i) => i.key === "monografia");
  const selo = reqs?.next_date;
  const prazo = selo ? formatDate(new Date(new Date(`${selo}T12:00:00-03:00`).getTime() - 14 * 86400000).toISOString()) : null;
  const aberta = (subAtual() ?? 4) >= 3;
  const quando = aberta ? (prazo ? `Envio aberto até ${prazo}.` : "Envio aberto.") : `Abre no subgrau ${me.grade_level}.3.`;
  return [quando, item?.detail && `${item.detail}.`].filter(Boolean).join(" ").replace(/\.\./g, ".");
}

function resumoPessoas() {
  const next = meetings[0];
  return next ? `${next.name}: ${longDate(next.date)}, ${HORA}.` : "Quem te acompanha e quando a Ágora se reúne.";
}

/** Depois do ofício completo, um convite discreto para quem não assina (some com "Hoje não" até amanhã). */
function conviteMagia() {
  let dispensado = null;
  try { dispensado = localStorage.getItem("agora-convite-magia"); } catch { /* sem armazenamento */ }
  if (dispensado === todayBR()) return null;
  const caixa = el("div", { class: "oficio-convite" },
    el("p", { class: "secundario" }, icon("cadeado", "16"), " Quem assina tem o ritual do mês com áudio, oficinas e as horas planetárias da semana em Magia na Prática."),
    el("div", { class: "item-acoes" },
      el("a", { class: "btn btn-linha btn-pequeno", href: "magia.html" }, "Conhecer"),
      el("button", { type: "button", class: "link", onclick: () => {
        try { localStorage.setItem("agora-convite-magia", todayBR()); } catch { /* sem armazenamento */ }
        caixa.remove();
      } }, "Hoje não")));
  return caixa;
}

/**
 * Contas criadas pela equipe (importação do Primeiro Selo) entram com uma senha provisória e
 * user_metadata.trocar_senha = true. O aviso fica até a pessoa trocar a senha; "Depois" só o esconde nesta visita.
 */
function renderSenhaAviso() {
  // Conta criada pela fila de cadastro: entrou pelo link e ainda não tem senha.
  if (session.user?.user_metadata?.criar_senha) {
    return el("section", { class: "boas-vindas aviso-senha", role: "status", "aria-label": "Crie sua senha" },
      el("div", {},
        el("p", { class: "boas-vindas-titulo" }, "Sua conta foi criada pelo link da fila."),
        el("p", {}, "Escolha uma senha para entrar das próximas vezes.")),
      el("div", { class: "aviso-senha-acoes" }, el("a", { class: "btn btn-pequeno", href: "perfil.html#seguranca" }, "Criar senha")));
  }
  if (!session.user?.user_metadata?.trocar_senha) return null;
  const key = `agora:senha-depois:${me.id}`;
  let adiado = false;
  try { adiado = sessionStorage.getItem(key) === "1"; } catch { /* sem armazenamento: mostra */ }
  if (adiado) return null;
  const box = el("section", { class: "boas-vindas aviso-senha", role: "status", "aria-label": "Troque sua senha" },
    el("div", {},
      el("p", { class: "boas-vindas-titulo" }, "Sua conta foi criada pela equipe com uma senha provisória."),
      el("p", {}, "Ela é a mesma de outras pessoas. Troque por uma senha só sua assim que puder.")),
    el("div", { class: "aviso-senha-acoes" },
      el("a", { class: "btn btn-pequeno", href: "perfil.html#seguranca" }, "Trocar senha"),
      el("button", {
        type: "button", class: "link",
        onclick: () => { try { sessionStorage.setItem(key, "1"); } catch { /* ok */ } box.remove(); },
      }, "Depois")));
  return box;
}

/**
 * O alto do Início: onde a pessoa está. O selo, o nome do grau em destaque, as quatro luas do grau
 * (uma por subgrau: feita, atual, por vir) e os requisitos do selo, que levam ao caminho completo.
 */
function renderOnde(grade, subs, sub) {
  const g = GRAUS[me.grade_level];
  const nome = me.grade_level === 8 ? grade.name
    : me.grade_level === 0 ? `Grau 0 · ${grade.name}` : `${gradeLabel(me.grade_level)} · ${grade.name} · ${g.planeta}`;
  const itens = reqs?.items ?? [];
  const feitos = itens.filter((i) => i.done).length;
  const atual = sub?.position ?? 0;
  const luas = me.grade_level >= 1 && me.grade_level <= 7 && subs.length
    ? el("ol", { class: "onde-luas", "aria-label": `Subgrau ${atual} de ${subs.length}` }, subs.map((s) => {
      const estado = s.position < atual ? "feita" : s.position === atual ? "atual" : "por-vir";
      return el("li", { class: `onde-lua lua-${estado}`, title: `${me.grade_level}.${s.position} · ${s.name}` }, luaSvg(estado === "por-vir" ? "vir" : estado));
    }))
    : null;
  return el("section", { class: "onde", "aria-labelledby": "t-onde" },
    el("a", { class: "onde-selo", href: "#cap-grau", "aria-label": "Ver o caminho até o selo", "data-ceu": "selo", onclick: entrarNoSelo }, selo(me.grade_level, 72)),
    el("div", { class: "onde-texto", "data-ceu": "texto" },
      el("h2", { id: "t-onde", class: "onde-nome" }, nome),
      el("p", { class: "onde-sub" }, ...[luas,
        sub && el("span", {}, `Subgrau ${me.grade_level}.${sub.position} · ${sub.name}`),
        itens.length ? el("a", { class: "onde-req", href: "#cap-grau" }, `${feitos} de ${itens.length} requisitos para o selo`) : null].filter(Boolean))));
}

/** O Manual do Grau I (Grimório dos Sete Selos, Livro I): inteiro para quem assina, 16 páginas para os outros. */
function renderManual() {
  return el("section", { class: "manual-chamada", "aria-labelledby": "t-manual" },
    el("div", {},
      el("h2", { id: "t-manual" }, "Grimório dos Sete Selos"),
      el("p", { class: "secundario" }, me.subscribed ? "Livro I · A Lua. As 236 páginas, abertas para você." : "Livro I · A Lua. As 16 primeiras páginas são abertas; o livro inteiro é para assinantes.")),
    el("a", { class: "btn", href: "manual.html" }, icon("ler", "16"), "Ler Manual Completo do Grau 1"));
}

/** "Para ler": o Caderno de Instrução e as leituras do subgrau (a central primeiro), lidas ou por ler. */
function renderParaLer(sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const ordem = { central: 0, complementar: 1, aprofundamento: 2 };
  const leituras = current.readings.filter((r) => inSub(r) && r.locked !== "subgrau")
    .sort((a, b) => (ordem[a.layer] ?? 3) - (ordem[b.layer] ?? 3)).slice(0, 4);
  const ancora = sub ? `#sub-${me.grade_level}-${sub.position}` : "#estudo";

  // "Ouvir" abre o player embaixo da linha e já começa a tocar; um segundo toque fecha.
  const botaoOuvir = (r, li) => {
    const b = el("button", { type: "button", class: "faixa-ouvir", "aria-expanded": "false", "aria-label": `Ouvir ${r.title} em voz alta` },
      icon("audio", "16"), "Ouvir");
    b.addEventListener("click", () => {
      const aberto = li.querySelector(".leitura-voz");
      if (aberto) { aberto.parar?.(); aberto.remove(); b.setAttribute("aria-expanded", "false"); return; }
      const voz = playerLeitura({ bucket: "textos", path: r.audio_path, rotulo: `${r.author} em voz alta` });
      li.append(voz);
      b.setAttribute("aria-expanded", "true");
      voz.querySelector(".leitura-play")?.click();
    });
    return b;
  };

  const linhaLeitura = (r) => {
    const li = el("li", { class: `faixa-leitura${r.read ? " lida" : ""}${r.locked ? " bloqueado" : ""}` });
    const abrir = r.locked
      ? el("a", { class: "link faixa-acao", href: assinarHref(me) }, icon("cadeado", "16"), "Assinar")
      : r.pdf_path
        ? el("button", { type: "button", class: "link link-ouro faixa-acao", onclick: (e) => openFile(e, "textos", r.pdf_path) }, "Abrir")
        : r.url && el("a", { class: "link link-ouro faixa-acao", href: r.url, target: "_blank", rel: "noopener" }, "Abrir", icon("seta-fora", "16"));
    li.append(
      el("span", { class: "faixa-marca", "aria-label": r.read ? "Lida" : "Por ler", role: "img" }, r.read ? icon("check", "16") : null),
      el("a", { class: "faixa-titulo", href: `#leitura-${r.id}` },
        el("span", { class: "item-autor" }, r.author), " · ", el("cite", {}, r.title),
        r.layer !== "central" && el("span", { class: "faixa-camada" }, r.layer === "complementar" ? " · complementar" : " · aprofundamento")),
      el("span", { class: "faixa-acoes" }, !r.locked && r.audio_path && botaoOuvir(r, li), abrir));
    return li;
  };

  return el("section", { class: "lado-bloco faixa-ler", "aria-labelledby": "t-ler" },
    el("h2", { id: "t-ler", class: "lado-titulo" }, "Para ler"),
    sub && el("p", { class: "lado-sub" }, `Subgrau ${me.grade_level}.${sub.position}`),
    leituras.length
      ? el("ul", { class: "faixa-leituras" }, leituras.map(linhaLeitura))
      : el("p", { class: "secundario" }, "As leituras deste subgrau aparecem aqui."),
    el("a", { class: "link faixa-todas", href: ancora }, "Todas as leituras do grau"));
}

/** "Esta semana": a próxima coisa marcada (reunião de quinta, prazo, encontro), em linha, sem cartão. */
function renderEstaSemana(grade) {
  const acao = nextAction(grade);
  if (!acao) return null;
  return el("section", { class: "lado-bloco esta-semana", "aria-labelledby": "t-semana" },
    el("h2", { id: "t-semana", class: "lado-titulo" }, acao.rotulo),
    el("p", { class: "semana-texto" }, acao.texto),
    acao.det && el("p", { class: "secundario semana-det" }, acao.det),
    (acao.link || acao.botao) && el("div", { class: "item-acoes" },
      acao.botao && el("button", { type: "button", class: "btn btn-pequeno", onclick: acao.botao.onclick }, acao.botao.label),
      acao.link && el("a", { class: acao.botao ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", href: acao.link.href, target: acao.link.ext ? "_blank" : null, rel: acao.link.ext ? "noopener" : null },
        acao.link.label, acao.link.ext ? icon("seta-fora", "16") : null),
      acao.link2 && el("a", { class: "btn btn-linha btn-pequeno", href: acao.link2.href }, acao.link2.label)));
}

/**
 * O Caderno do subgrau atual, em destaque logo abaixo do "Você está aqui", com a Instrução do grau num link
 * ao lado. Na primeira lua, ou se o Caderno da lua ainda não tem texto, o destaque é a própria Instrução,
 * que funda o grau (trancada para quem não assina, com o convite).
 */
function renderCaderno(grade, sub) {
  const textos = current.texts ?? [];
  const instrucao = textos.find((x) => x.kind === "instrucao");
  const daLua = sub && textos.find((x) => x !== instrucao && x.subgrade_position === sub.position && !x.locked && (x.has_body || x.pdf_path));
  const t = daLua || instrucao;
  if (!t) return null;
  const trancado = t.locked === "assinatura";
  if (t.locked && !trancado) return null; // abre num subgrau futuro: fica só na lista do Estudo
  const acoes = trancado
    ? [el("a", { class: "btn", href: assinarHref(me) }, icon("cadeado", "16"), "Assinar para ler")]
    : [t.has_body && el("a", { class: "btn", href: `caderno.html?id=${t.id}` }, icon("ler", "16"), "Ler o Caderno"),
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha", onclick: (e) => { openFile(e, "textos", t.pdf_path); logOpen(t.id, "pdf"); } }, icon("arquivo", "16"), "PDF")];
  // O áudio do Caderno toca aqui mesmo, sem abrir outra aba.
  const voz = !trancado && t.audio_path
    && playerLeitura({ bucket: "textos", path: t.audio_path, rotulo: "Ouvir em voz alta", aoAbrir: () => logOpen(t.id, "audio") });
  return el("section", { class: `instrucao-destaque${trancado ? " bloqueado" : ""}`, "aria-labelledby": "t-instrucao" },
    el("figure", { class: "instrucao-gravura" }, imagemGravura(me.grade_level, { decorativa: true })),
    el("div", { class: "instrucao-texto" },
      el("p", { class: "rotulo" }, daLua ? `O texto do subgrau ${me.grade_level}.${sub.position}` : `O texto do ${gradeLabel(me.grade_level)}`),
      el("h2", { id: "t-instrucao" }, el("span", { class: "instrucao-tipo" }, textLabel({ ...t, title: null })), t.title),
      t.summary && el("p", { class: "instrucao-resumo" }, t.summary),
      el("p", { class: "ajuda" }, trancado
        ? "O Caderno de Instrução abre o grau: o que ele pede, o céu que ele rege e por onde começar. É para assinantes."
        : daLua ? "É o Caderno desta lua: leia antes das leituras do mês."
        : `É a base do ${grade?.name ? `grau de ${grade.name}` : "grau"}: leia antes das leituras do mês e volte a ele ao longo do grau.`),
      el("div", { class: "item-acoes" }, ...acoes.filter(Boolean)),
      voz,
      daLua && instrucao?.has_body && el("p", { class: "instrucao-base" }, "Para reler: ",
        el("a", { class: "link link-ouro", href: `caderno.html?id=${instrucao.id}` }, textLabel(instrucao), icon("seta", "16")))));
}

/** Minutos entre agora e o horário fixo (Brasília), pelo caminho mais curto no relógio. */
function minutosDoHorario() {
  const [h, m] = (me.horario_fixo ?? "21:00").split(":").map(Number);
  const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [ah, am] = agora.split(":").map(Number);
  const dif = Math.abs((ah * 60 + am) - (h * 60 + m));
  return Math.min(dif, 1440 - dif);
}

/** Noite de encontro (a partir das 20h30): o encontro de hoje, se houver. */
function encontroDeHoje() {
  const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  if (agora < "20:30") return null;
  return meetings.find((m) => m.date === todayBR()) ?? null;
}

function nextAction(grade) {
  // Perto do horário fixo: o ofício do dia (a chama da vela fica alta quando ele é feito no horário).
  if (oficio && !oficio.completed_at && minutosDoHorario() <= 60) {
    return { rotulo: "Seu horário", texto: `É a hora do seu ofício (${oficio.horario_fixo}).`,
      det: "Feito no horário fixo, a chama da vela fica alta.", link: { href: "#oficio", label: "Ir ao ofício" } };
  }
  if (praticaLiberada(me) && !oficio && !presenca?.no_horario && minutosDoHorario() <= 60) {
    return { rotulo: "Seu horário", texto: `É a hora da sua vela (${(me.horario_fixo ?? "21:00").slice(0, 5)}).`,
      det: "A constância é a primeira lição do Grau I: volte ao mesmo horário todos os dias.",
      botao: { label: "Acender a vela", onclick: acenderVela }, link: { href: "perfil.html#ceu", label: "Ver a vela" } };
  }
  // Noite de encontro: marcar presença.
  const enc = encontroDeHoje();
  if (enc && !presencaEncontro) {
    return { rotulo: "Hoje à noite", texto: `${enc.name}, ${HORA}.`, det: "Depois de participar, registre a sua presença.",
      botao: { label: "Estive no encontro", onclick: marcarEncontro } };
  }
  return nextActionResto(grade);
}

let presencaEncontro = false;
async function acenderVela() {
  const { data, error } = await sb.rpc("registrar_presenca", { p_vela: true });
  if (error) return toast(authMessage(error), "erro");
  presenca = data;
  toast("Vela acesa. Até amanhã, no mesmo horário.");
  render();
}
async function marcarEncontro() {
  const { error } = await sb.rpc("marcar_presenca_encontro");
  if (error) return toast(authMessage(error), "erro");
  presencaEncontro = true;
  toast("Presença no encontro registrada.");
  render();
}

// ---------- Prática do dia: meditação com o sigilo ----------

const MINUTOS_SUBGRAU = [5, 5, 10, 15, 20];

function renderPractice(grade) {
  if (!praticaLiberada(me) || oficio?.stage) return null; // com o ofício, a prática do dia está no cartão do topo
  const min = MINUTOS_SUBGRAU[subAtual() ?? 1] ?? 10;
  return el("section", { class: "bloco pratica-dia", id: "pratica-dia", "aria-labelledby": "t-pratica-dia" },
    el("h2", { id: "t-pratica-dia", class: "titulo-secao" }, el("span", { class: "romano", "aria-hidden": "true" }, "☾"), "Prática do dia"),
    el("div", { class: "pratica-dia-corpo" },
      sigilo(72, { classe: "pratica-sigilo" }),
      el("div", {},
        el("p", { class: "pratica-titulo" }, "Meditação com o sigilo"),
        el("p", { class: "secundario" }, `${min} minutos · vela acesa, olhar fixo, a palavra ${grade.word ? (ehGrego(grade.word) ? `${grade.word} (lê-se ${transliterar(grade.word)})` : grade.word) : "do grau"} como mantra.`),
        meditacaoHoje
          ? el("p", { class: "tag tag-ok" }, icon("check", "16"), `Feita hoje · ${String(meditacaoHoje.duration_min ?? min).replace(".", ",")} min`)
          : null,
        el("div", { class: "item-acoes" },
          el("a", { class: meditacaoHoje ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", href: "meditacao.html" }, meditacaoHoje ? "Meditar de novo" : "Começar a prática"),
          el("a", { class: "link link-ouro", href: "perfil.html#diario" }, "Ver o diário")))));
}

function nextActionResto(grade) {
  const abertas = reviews.filter((r) => !r.verdict);
  if (abertas.length) {
    const prazo = abertas.map((r) => r.due_at).sort()[0];
    return { rotulo: "Esperando você", texto: `${abertas.length} ${abertas.length === 1 ? "monografia espera" : "monografias esperam"} a sua leitura.`,
      det: `Prazo mais próximo: ${formatDate(prazo)}.`, link: { href: "avaliar.html", label: "Ler e avaliar" } };
  }
  const quinta = reuniaoAtual(reunioes);
  const acaoQuinta = quinta && { rotulo: "Reunião de quinta", texto: `${quinta.titulo}, ${quandoReuniao(quinta)}, ${HORA}.`,
    det: quinta.leitura && `Para ler antes: ${quinta.leitura}.`, link: { href: "#reunioes", label: "Ver a pauta" } };
  if (quinta && !quinta.estive && Date.parse(quinta.quando) - Date.now() < 2 * 86400000) return acaoQuinta;
  const mono = reqs?.items?.find((i) => i.key === "monografia");
  const prazoMono = reqs?.next_date ? new Date(`${reqs.next_date}T12:00:00-03:00`).getTime() - 14 * 86400000 : null;
  if (mono && !mono.done && (subAtual() ?? 4) >= 3 && prazoMono && !/Enviada|leitura/.test(mono.detail)
      && prazoMono - Date.now() < 21 * 86400000) {
    const dias = Math.max(0, Math.ceil((prazoMono - Date.now()) / 86400000));
    return { rotulo: "Prazo chegando", texto: `A monografia do grau vence em ${dias} ${dias === 1 ? "dia" : "dias"}.`,
      det: grade.monograph_theme, link: { href: "perfil.html?monografia=abrir#monografias", label: "Abrir o rascunho" } };
  }
  const p = rel?.padrinho;
  if (p && me.grade_level <= 1) {
    const passo = sponsorPlan(p.since, allMeetings).find((s) => !(p.steps ?? []).includes(s.step) && s.date);
    if (passo && new Date(`${passo.date}T12:00:00-03:00`) - Date.now() < 7 * 86400000) {
      return { rotulo: "Esta semana", texto: `Conversa com ${p.nickname || p.name}: ${passo.label.toLowerCase()}.`,
        det: `Data sugerida: ${longDate(passo.date)}.`, link: { href: "#padrinho", label: "Ver os encontros" } };
    }
  }
  // A leitura da semana fica em "Para ler" (renderParaLer), não aqui.
  const next = meetings[0];
  if (quinta && !quinta.estive && (!next || quinta.quando < `${next.date}T23`)) return acaoQuinta;
  if (next) {
    return { rotulo: "Próximo encontro", texto: `${next.name}, ${longDate(next.date)}, ${HORA}.`, det: describeMeeting(next.name) };
  }
  return null;
}

/**
 * Ao lado do ofício, antes das leituras: o objetivo do grau e o fio fixo (Dante e Agrippa),
 * que atravessa o grau inteiro, para o estudo do dia ter um rumo.
 */
function renderObjetivo(grade) {
  if (!(me.grade_level >= 1) || !(grade?.description || grade?.dante || grade?.agrippa)) return null;
  const fio = [
    grade.dante && ["Dante", grade.dante],
    grade.agrippa && ["Agrippa, Filosofia Oculta", grade.agrippa],
  ].filter(Boolean);
  return el("section", { class: "lado-bloco objetivo-grau", "aria-labelledby": "t-objetivo" },
    el("h2", { id: "t-objetivo", class: "lado-titulo" }, "Objetivo do grau"),
    grade.description && el("p", { class: "objetivo-texto" }, grade.description),
    fio.length > 0 && el("div", { class: "fio-fixo" },
      el("h3", { class: "fio-titulo" }, "Fio fixo"),
      el("p", { class: "lado-sub" }, "Leitura que acompanha o grau inteiro, ao lado das leituras de cada lua."),
      el("dl", { class: "fio-lista" }, fio.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v))))));
}

function renderHowItWorks() {
  const qa = [
    ["O que é um grau?", "Um degrau da escada, com cerca de três meses de leituras e uma prática. São sete graus, da Lua a Saturno, e a Oitava. Antes deles fica o Grau 0, a porta."],
    ["E uma etapa?", "Um passo da prática do grau. A etapa avança a cada sete dias de prática, sem passar à frente do subgrau."],
    ["O que é um subgrau?", "Cada grau tem quatro subgraus, um por lua cheia. A cada lua cheia abre o subgrau seguinte, com um novo texto e uma nova leitura central."],
    ["O que é um selo?", "O encontro que marca a passagem de um grau para o seguinte, nos solstícios e equinócios. Quem cumpriu os requisitos sobe automaticamente na data do selo."],
    ["O que são os Cadernos?", "Os textos que a Ágora escreve para você ler: o Caderno de Instrução e três Cadernos por grau, um a cada subgrau. “Monografia” é só o que você escreve."],
    ["Como se sobe de grau?", "Do Grau I ao VII você escreve uma monografia por grau, sobre o tema do grau. Ela abre no subgrau 3 e vai até 14 dias antes do selo. Dois membros sorteados respondem quatro perguntas com sim ou não; quatro “sim” passam. Com “ainda não”, você revê e tenta de novo no selo seguinte, sem punição. O diário é privado e não é avaliado."],
    ["O que é a reunião de quinta?", "Toda quinta, às 21h, os graus conversam juntos no Discord sobre uma leitura. A pauta fica no Início, com o trecho e três perguntas. Dá para vir sem ter lido, e só para ouvir. Cada presença conta na assiduidade e no ranking."],
    ["O que faz o padrinho?", "É quem te convidou e acompanha seus primeiros passos no Grau I, em três conversas. Não manda em você nem avalia o seu trabalho."],
    ["O que significa o sigilo estar ativo?", "Na noite do Primeiro Selo, o sigilo da Ágora foi consagrado e ligado a você. A partir do Grau I ele está ativo: você o recarrega na prática diária e ele acompanha sua subida pelos céus. No nível 0, antes do rito, o sigilo permanece desativado."],
    ["Por que um horário fixo?", "A primeira lição do Grau I é a constância. Escolha um horário fixo e volte a ele todos os dias. A vela mostra os seus últimos 14 dias: derrete quando você se ausenta e se refaz quando você volta."],
    ["O que são as três camadas de leitura?", "A leitura central é para todos. A complementar amplia o tema; o aprofundamento traz um texto mais difícil ou acadêmico. Essas duas são opcionais."],
  ];
  return el("div", { class: "como-funciona" },
    el("p", { class: "item-acoes" }, botaoRever(me, render), botaoInstalar(), el("a", { class: "link", href: "glossario.html" }, "Abrir o glossário")),
    el("dl", {}, qa.map(([q, a]) => el("div", {}, el("dt", {}, q), el("dd", {}, a)))));
}

// ---------- Âncora do endereço ----------

/**
 * Vai até o alvo do endereço (#oficio, #leitura-…, #aula-…, #nota-…, vindos da busca ou de um e-mail):
 * abre os <details> em volta, rola até ele e, numa anotação, já deixa o cursor no campo.
 */
function irParaAncora() {
  if (!location.hash) return;
  if (location.hash === "#dupla") history.replaceState(null, "", "#reunioes"); // e-mails e avisos antigos
  let alvo = null;
  try { alvo = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
  if (!alvo) return;
  abrirAte(alvo);
  alvo.scrollIntoView({ block: alvo.matches("li, textarea") ? "center" : "start", behavior: "instant" });
  if (alvo.matches("textarea")) alvo.focus({ preventScroll: true });
}
addEventListener("hashchange", () => { if (!mergulho.ativo) irParaAncora(); }); // no mergulho, a chegada já posicionou a página

/** O selo leva ao caminho do grau por um mergulho no céu; sem o céu, o link salta como sempre. */
function entrarNoSelo(e) {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const link = e.currentTarget;
  const foi = mergulhar(link, app, () => {
    const raiz = document.documentElement;
    raiz.style.scrollBehavior = "auto"; // o corte acontece no escuro: sem rolagem visível
    location.hash = link.hash;
    irParaAncora();
    raiz.style.scrollBehavior = "";
  });
  if (foi) e.preventDefault();
}

// ---------- Conta criada pelo Google ----------

/**
 * Contas criadas pelo Google chegam sem a confirmação de 18 anos e dos termos. Quem marcou a caixa no
 * cadastro passa direto; os outros confirmam aqui antes de ver o portal. O convite digitado no
 * cadastro com Google também é resgatado aqui.
 */
async function confirmarIdade() {
  const ler = (k) => { try { const v = localStorage.getItem(k); localStorage.removeItem(k); return v; } catch { return null; } };
  const convite = ler("agora_convite");
  if (convite) sb.rpc("redeem_invite", { p_code: convite }).then(() => {}, () => {});
  if (!("age_confirmed_at" in me) || me.age_confirmed_at) return;
  if (!ler("agora_idade_ok")) {
    const caixa = el("input", { type: "checkbox" });
    const erro = el("p", { class: "erro", role: "alert" });
    erro.hidden = true;
    const ok = await new Promise((resolve) => {
      const dlg = el("dialog", { class: "dialogo", "aria-labelledby": "t-idade" },
        el("form", { method: "dialog", class: "formulario", onsubmit: (e) => {
          if (!caixa.checked) { e.preventDefault(); erro.textContent = "Marque a confirmação para continuar."; erro.hidden = false; return; }
          resolve(true);
        } },
          el("h2", { id: "t-idade" }, "Antes de entrar"),
          el("p", { class: "secundario" }, "A Ágora é para quem tem 18 anos ou mais."),
          el("label", { class: "check" }, caixa, " Tenho 18 anos ou mais e concordo com os ",
            el("a", { href: "termos.html", target: "_blank" }, "termos de uso"), " e a ",
            el("a", { href: "privacidade.html", target: "_blank" }, "política de privacidade"), "."),
          erro,
          el("div", { class: "dialogo-acoes" },
            el("button", { type: "button", class: "btn btn-linha", onclick: () => resolve(false) }, "Sair"),
            el("button", { type: "submit", class: "btn" }, "Continuar"))));
      dlg.addEventListener("cancel", (e) => e.preventDefault()); // Esc não fecha: é preciso escolher
      document.body.append(dlg);
      dlg.showModal();
    });
    document.querySelector("dialog.dialogo")?.remove();
    if (!ok) {
      await sb.auth.signOut();
      location.replace("index.html");
      return new Promise(() => {});
    }
  }
  const { data, error } = await sb.rpc("confirmar_idade");
  if (error) throw error;
  me.age_confirmed_at = data;
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  const [p, m] = await Promise.all([
    sb.rpc("my_profile"),
    sb.from("meetings").select("date, name").gte("date", todayBR()).order("date").limit(8),
  ]);
  for (const r of [p, m]) if (r.error) throw r.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  definirEstado({ me: p.data });
  await confirmarIdade();
  setGradeAccent(me.grade_level);
  definirEstado({ meetings: m.data });
  const [c, r, q, v, rq] = await Promise.all([
    sb.rpc("grade_content", { p_level: me.grade_level }),
    sb.rpc("my_relationships"),
    sb.rpc("my_requirements"),
    sb.rpc("my_reviews"),
    carregarReunioes(),
  ]);
  if (c.error) throw c.error;
  definirEstado({ current: c.data, reunioes: rq });
  rel = r.data ?? null;
  definirEstado({ reqs: q.data ?? null });
  reviews = v.data ?? [];
  // Anotações nas leituras, presença do dia (automática) e meditação de hoje.
  const nada = Promise.resolve({ data: null });
  const [n, pr, md, of, ps, sk, bd, st] = await Promise.all([
    sb.from("reading_notes").select("reading_id, body, updated_at"),
    praticaLiberada(me) ? sb.rpc("registrar_presenca", { p_vela: false }) : nada,
    praticaLiberada(me) ? sb.from("journal_entries").select("id, duration_min, date").eq("kind", "meditacao").eq("date", todayBR()).limit(1) : Promise.resolve({ data: [] }),
    praticaLiberada(me) ? sb.rpc("today_office") : nada,
    sb.rpc("pergunta_selo"),
    // Etapas da prática do grau, para os selos de etapa em "Caminho até o selo".
    praticaLiberada(me) ? sb.rpc("my_sky") : nada,
    praticaLiberada(me) ? sb.rpc("insignias_de", { p_profile: me.id }) : nada,
    praticaLiberada(me) ? sb.rpc("current_stage") : nada,
  ]);
  pratica = { sky: sk.data ?? null, badges: bd.data ?? [], stage: st.data ?? null };
  oficio = of.data ?? null;
  perguntaSelo = ps.error ? null : ps.data ?? null;
  definirEstado({ notas: new Map((n.data ?? []).map((x) => [x.reading_id, x])) });
  presenca = pr.data ?? null;
  meditacaoHoje = md.data?.[0] ?? null;
  // Datas sugeridas dos encontros de padrinho: calendário desde o início do vínculo mais antigo.
  const desde = [rel?.padrinho?.since, ...(rel?.afilhados ?? []).map((a) => a.since)].filter(Boolean).sort()[0];
  if (desde) {
    const { data } = await sb.from("meetings").select("date, name").gte("date", desde.slice(0, 10)).order("date").limit(24);
    allMeetings = data ?? [];
  }
  if (me.subscribed || me.is_staff) grupo = (await sb.rpc("grupo_assinantes")).data ?? null;
  await carregarRanking(false);
  ajustarNavegacao(me, { avaliar: reviews.length > 0 });
  await prepararJornada(me);
  iniciarCeu();
  iniciarRito(app);
  cena = passagemDaVisita();
  render();
  irParaAncora();
  if (cena) await mostrarPassagem(cena);
  vigiarVirada();
  setTimeout(async () => { // depois da cena, um respiro para ver o selo
    await apresentarPortal(me, render);
    avisarMudanca({ me, user: session.user, dados: reunioes, antiga: rel?.antiga_dupla ?? null, redesenhar: redesenharReuniao });
  }, cena ? 3000 : 0);
  // A sala abre sozinha no cartão às 20h30 da quinta, e o cartão passa à pauta seguinte quando a noite acaba.
  let agora = momento(reunioes);
  setInterval(() => { const m = momento(reunioes); if (m !== agora) { agora = m; redesenharReuniao(); } }, 60000);
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}

// ---------- A passagem de grau: a cena do sigilo, uma vez por passagem ----------

function chavePassagem() { return `agora:passagem:${me.id}`; } // função: a página já a usa antes desta linha

/** Qual cena esta visita mostra. A equipe e o modo de exemplo podem rever com ?passagem=1.2 (ou 1.1). */
function passagemDaVisita() {
  const pedida = /^([1-7])\.([1-4])$/.exec(new URLSearchParams(location.search).get("passagem") ?? "");
  if (pedida && (MOCK || me.is_staff)) return { ...passagem(Number(pedida[1]), Number(pedida[2])), ensaio: true };
  if (MOCK) return null;
  // O que já foi visto fica neste aparelho e na conta: quem viu no celular não vê de novo no computador.
  const vistos = [storage((s) => s.getItem(chavePassagem())), session.user?.user_metadata?.passagem];
  const p = passagemPendente({ nivel: me.grade_level, sub: subAtual(), hoje: todayBR(), encontros: meetings, agora: Date.now() });
  return p && vistos.includes(p.chave) ? null : p;
}

async function mostrarPassagem(p) {
  const s = current.subgrades.find((x) => x.position === p.sub);
  if (!s) return;
  try {
    await viverPassagem(p, palavras(p, { grau: gradeLabel(p.nivel), nomeGrau: GRAUS[p.nivel].nome, nome: s.name, sentido: s.meaning }), {
      pagina: app,
      vista() {
        if (p.ensaio) return;
        storage((x) => x.setItem(chavePassagem(), p.chave));
        sb.auth.updateUser({ data: { passagem: p.chave } }).then(() => {}, () => {});
      },
    });
  } catch (err) { console.error("passagem:", err); }
}

/** Página aberta antes das 22h da noite de encontro: ao voltar para ela depois, recarrega e a cena aparece. */
function vigiarVirada() {
  const virada = viradaDeHoje(todayBR(), meetings, Date.now());
  if (!virada) return;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() < virada) return;
    const escrevendo = [...document.querySelectorAll("textarea, input")].some((c) => /** @type {HTMLInputElement} */ (c).value !== /** @type {HTMLInputElement} */ (c).defaultValue);
    if (!escrevendo) location.reload();
  });
}

/** O que o selo desenhado mostra: as tarefas de hoje, as mansões da lunação e o planeta do grau. */
function pintarSelo() {
  ceu.estado({
    luz: [oficio?.reading_done, oficio?.practice_done, oficio?.journal_done].map(Boolean),
    mansoes: pratica.sky?.mansions ?? [], hoje: pratica.sky?.today ?? null,
    planeta: me.grade_level >= 1 && me.grade_level <= 7 ? me.grade_level - 1 : -1,
    desperto: me.grade_level > 0,
    cheio: current.subgrades.length ? (subAtual() ?? 0) / 4 : 0,
  });
}

/** Depois de uma tarefa, a mansão de hoje pode ter acendido. */
async function atualizarSelo() {
  if (!ceu.vivo) return;
  const { data } = await sb.rpc("my_sky");
  if (data) { pratica = { ...pratica, sky: data }; pintarSelo(); }
}

/** Só o cartão da reunião (a página inteira fica como está). */
function redesenharReuniao() {
  const velho = document.getElementById("reunioes");
  const novo = renderReuniao({ me, dados: reunioes, redesenhar: redesenharReuniao });
  if (!velho) return;
  if (novo) { velho.replaceWith(novo); marcarTermos(novo); } else velho.remove();
}

/** Busca o ranking (todos os graus; a equipe vê sem entrar). */
async function carregarRanking(redesenhar = true) {
  ranking = (await sb.rpc("ranking_membros")).data ?? null;
  if (redesenhar) { render(); document.querySelector(".ranking")?.scrollIntoView({ block: "nearest" }); }
}
